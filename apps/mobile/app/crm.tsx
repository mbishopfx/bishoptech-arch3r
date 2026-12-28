import { useLingui } from "@lingui/react/macro";
import type { CrmLead, CrmStage } from "@rakazo/contracts";
import { CRM_STAGES } from "@rakazo/contracts";
import { useState } from "react";
import { ScrollView, Text, TextInput, View } from "react-native";
import { NativeActionButton } from "../components/native/native-action-button";
import { useMobileTokens } from "../lib/native/native";
import { useScreenHeader } from "../lib/navigation/screen-header";
import { refreshRpcQueries, rpcQuery, useSave } from "../lib/query/query";
import { useScreenQuery } from "../lib/query/screen-query";
import * as SecureStore from "expo-secure-store";

const ARCH3R_AUTH = "https://fqlevtibcjkflvcczcce.supabase.co/auth/v1/token?grant_type=password";
const ARCH3R_KEY = "sb_publishable_zp-XFxoRL6RjdGwVhv8stw_PNhFiqnC";

const STAGE_LABEL: Record<CrmStage, string> = {
  new: "New",
  qualified: "Qualified",
  outreach: "Outreach",
  replied: "Replied",
  meeting: "Meeting",
  won: "Won",
  lost: "Lost",
};

async function arch3rAccessToken(email: string, password: string) {
  const response = await fetch(ARCH3R_AUTH, {
    method: "POST",
    headers: { apikey: ARCH3R_KEY, "content-type": "application/json" },
    body: JSON.stringify({ email: email.trim(), password }),
  });
  const body = (await response.json().catch(() => null)) as { access_token?: string } | null;
  if (!response.ok || !body?.access_token) {
    throw new Error("That ARCH3R email or password was not accepted.");
  }
  return body.access_token;
}

export default function CrmScreen() {
  const { t } = useLingui();
  const tokens = useMobileTokens();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [connectorToken, setConnectorToken] = useState<string | null>(null);
  useScreenHeader({ title: t`CRM` });
  const statusRead = rpcQuery("crm/status");
  const listRead = rpcQuery("crm/list", {});
  const status = useScreenQuery(statusRead);
  const leads = useScreenQuery(listRead);
  const connect = useSave({
    sensitive: true,
    save: async (input: { email: string; password: string }, send) => {
      const accessToken = await arch3rAccessToken(input.email, input.password);
      const link = await send("crm/connect", { accessToken });
      await send("capabilities/install", {
        kind: "mcp",
        name: "ARCH3R CRM",
        source: "https://www.arch3rai.com/api/mcp/crm",
        credential: link.credential,
        config: { preset: "custom", auth: { type: "bearer" } },
      });
      return link.credential;
    },
    onSaved: (credential) => {
      setPassword("");
      setConnectorToken(credential);
      void SecureStore.setItemAsync("arch3r.crmConnectorToken", credential);
      void refreshRpcQueries("crm/status");
      void refreshRpcQueries("crm/list");
    },
  });
  const rows = leads.data ?? [];
  return (
    <ScrollView
      contentInsetAdjustmentBehavior="automatic"
      contentContainerStyle={{ padding: 16, gap: 16 }}
      keyboardShouldPersistTaps="handled"
    >
      {connectorToken ? (
        <View style={{ gap: 6 }}>
          <Text style={{ color: tokens.foreground, fontWeight: "600" }}>{t`Connector for other platforms`}</Text>
          <Text selectable style={{ color: tokens.mutedForeground }}>
            https://www.arch3rai.com/api/mcp/crm
          </Text>
          <Text selectable style={{ color: tokens.foreground }}>
            {connectorToken}
          </Text>
        </View>
      ) : null}
      {status.data?.connected ? (
        <Text style={{ color: tokens.mutedForeground }}>{t`ARCH3R CRM is connected.`}</Text>
      ) : (
        <View style={{ gap: 10 }}>
          <Text style={{ color: tokens.foreground, fontSize: 18, fontWeight: "600" }}>
            {t`Sign in to ARCH3R CRM`}
          </Text>
          <Text style={{ color: tokens.mutedForeground }}>
            {t`Use the same email and password you use to sign in to ARCH3R.`}
          </Text>
          <TextInput
            autoCapitalize="none"
            autoComplete="username"
            keyboardType="email-address"
            onChangeText={setEmail}
            placeholder={t`Email`}
            placeholderTextColor={tokens.mutedForeground}
            style={{
              color: tokens.foreground,
              backgroundColor: tokens.muted,
              borderRadius: 12,
              padding: 14,
            }}
            value={email}
          />
          <TextInput
            autoComplete="current-password"
            onChangeText={setPassword}
            placeholder={t`Password`}
            placeholderTextColor={tokens.mutedForeground}
            secureTextEntry
            style={{
              color: tokens.foreground,
              backgroundColor: tokens.muted,
              borderRadius: 12,
              padding: 14,
            }}
            value={password}
          />
          {connect.error ? (
            <Text style={{ color: tokens.destructive }}>{connect.error.message}</Text>
          ) : null}
          <NativeActionButton
            disabled={connect.pending || !email.trim() || !password}
            label={connect.pending ? t`Connecting…` : t`Connect ARCH3R CRM`}
            onPress={() => connect.run({ email, password })}
          />
        </View>
      )}
      {CRM_STAGES.map((stage) => {
        const group = rows.filter((lead) => lead.stage === stage);
        if (group.length === 0) return null;
        return (
          <View key={stage} style={{ gap: 8 }}>
            <Text style={{ color: tokens.mutedForeground }}>{STAGE_LABEL[stage]}</Text>
            {group.map((lead) => (
              <LeadRow key={lead.id} lead={lead} />
            ))}
          </View>
        );
      })}
      {leads.data && rows.length === 0 ? (
        <Text style={{ color: tokens.mutedForeground }}>{t`No leads yet.`}</Text>
      ) : null}
    </ScrollView>
  );
}

function LeadRow({ lead }: { lead: CrmLead }) {
  const tokens = useMobileTokens();
  return (
    <View style={{ backgroundColor: tokens.muted, borderRadius: 14, padding: 14 }}>
      <Text style={{ color: tokens.foreground, fontWeight: "600" }}>{lead.name}</Text>
      {lead.company ? (
        <Text style={{ color: tokens.mutedForeground, marginTop: 2 }}>{lead.company}</Text>
      ) : null}
    </View>
  );
}
