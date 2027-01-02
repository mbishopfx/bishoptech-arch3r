import { useLingui } from "@lingui/react/macro";
import type { CrmLead, CrmStage } from "@rakazo/contracts";
import { CRM_STAGES } from "@rakazo/contracts";
import * as SecureStore from "expo-secure-store";
import { useMemo, useState } from "react";
import { Pressable, ScrollView, Text, TextInput, View } from "react-native";
import { NativeActionButton } from "../components/native/native-action-button";
import { useMobileTokens } from "../lib/native/native";
import { useScreenHeader } from "../lib/navigation/screen-header";
import { refreshRpcQueries, rpcQuery, useSave } from "../lib/query/query";
import { useScreenQuery } from "../lib/query/screen-query";

const ARCH3R_AUTH = "https://fqlevtibcjkflvcczcce.supabase.co/auth/v1/token?grant_type=password";
const ARCH3R_KEY = "sb_publishable_zp-XFxoRL6RjdGwVhv8stw_PNhFiqnC";

type BoardSection =
  | "now"
  | "leads"
  | "workflow"
  | "channels"
  | "icps"
  | "enrichment"
  | "money"
  | "health"
  | "calls"
  | "notes";

const BOARD: Array<[BoardSection, string]> = [
  ["now", "Now"],
  ["leads", "Leads"],
  ["workflow", "Workflow"],
  ["channels", "Channels"],
  ["icps", "ICPs"],
  ["enrichment", "Enrichment"],
  ["money", "Money"],
  ["health", "Health"],
  ["calls", "Calls"],
  ["notes", "Notes"],
];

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

function refreshCrm() {
  void refreshRpcQueries("crm/status");
  void refreshRpcQueries("crm/list");
}

export default function CrmScreen() {
  const { t } = useLingui();
  const tokens = useMobileTokens();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [query, setQuery] = useState("");
  const [stage, setStage] = useState<CrmStage | "all">("all");
  const [section, setSection] = useState<BoardSection>("now");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const [draftName, setDraftName] = useState("");
  const [draftCompany, setDraftCompany] = useState("");
  const [draftEmail, setDraftEmail] = useState("");
  useScreenHeader({ title: t`Mission Control` });
  const status = useScreenQuery(rpcQuery("crm/status"));
  const leads = useScreenQuery(
    rpcQuery("crm/list", {
      query: query.trim() || undefined,
      stage: stage === "all" ? undefined : stage,
    }),
  );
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
      await SecureStore.setItemAsync("arch3r.crmConnectorToken", link.credential);
    },
    onSaved: () => {
      setPassword("");
      refreshCrm();
    },
  });
  const move = useSave({
    save: (input: { id: string; stage: CrmStage }, send) => send("crm/setStage", input),
    onSaved: refreshCrm,
  });
  const addNote = useSave({
    save: (input: { id: string; summary: string }, send) => send("crm/addNote", input),
    onSaved: () => {
      setNote("");
      refreshCrm();
    },
  });
  const addLead = useSave({
    save: (input: { name: string; company?: string; email?: string }, send) =>
      send("crm/upsert", input),
    onSaved: () => {
      setDraftName("");
      setDraftCompany("");
      setDraftEmail("");
      refreshCrm();
    },
  });
  const rows = leads.data ?? [];
  const selected = useMemo(
    () => rows.find((lead) => lead.id === selectedId) ?? null,
    [rows, selectedId],
  );
  const field = {
    color: tokens.foreground,
    backgroundColor: tokens.muted,
    borderRadius: 12,
    padding: 14,
  };
  return (
    <ScrollView
      contentInsetAdjustmentBehavior="automatic"
      contentContainerStyle={{ padding: 16, gap: 16 }}
      keyboardShouldPersistTaps="handled"
    >
      {status.data?.connected ? (
        <Text style={{ color: tokens.mutedForeground }}>
          {t`ARCH3R CRM is connected. ${status.data.leadCount} leads.`}
        </Text>
      ) : (
        <View style={{ gap: 10 }}>
          <Text style={{ color: tokens.foreground, fontSize: 18, fontWeight: "600" }}>
            {t`Sign in to ARCH3R CRM`}
          </Text>
          <TextInput
            autoCapitalize="none"
            keyboardType="email-address"
            onChangeText={setEmail}
            placeholder={t`Email`}
            placeholderTextColor={tokens.mutedForeground}
            style={field}
            value={email}
          />
          <TextInput
            onChangeText={setPassword}
            placeholder={t`Password`}
            placeholderTextColor={tokens.mutedForeground}
            secureTextEntry
            style={field}
            value={password}
          />
          {connect.error ? <Text style={{ color: tokens.destructive }}>{connect.error.message}</Text> : null}
          <NativeActionButton
            disabled={connect.pending || !email.trim() || !password}
            label={connect.pending ? t`Connecting…` : t`Connect ARCH3R CRM`}
            onPress={() => connect.run({ email, password })}
          />
        </View>
      )}
      <TextInput
        onChangeText={setQuery}
        placeholder={t`Search leads`}
        placeholderTextColor={tokens.mutedForeground}
        style={field}
        value={query}
      />
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
        <StageChip current={stage} label={t`All`} onPress={() => setStage("all")} value="all" />
        {CRM_STAGES.map((item) => (
          <StageChip
            current={stage}
            key={item}
            label={STAGE_LABEL[item]}
            onPress={() => setStage(item)}
            value={item}
          />
        ))}
      </ScrollView>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
        {BOARD.map(([id, label]) => (
          <StageChip current={section} key={id} label={label} onPress={() => setSection(id)} value={id} />
        ))}
      </ScrollView>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
        {[
          [t`Replies`, rows.filter((lead) => lead.stage === "replied").length],
          [t`Meetings`, rows.filter((lead) => lead.stage === "meeting").length],
          [t`Checking`, rows.filter((lead) => lead.stage === "outreach").length],
        ].map(([label, count]) => (
          <View key={String(label)} style={{ backgroundColor: tokens.muted, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 8 }}>
            <Text style={{ color: tokens.foreground, fontWeight: "700" }}>{count}</Text>
            <Text style={{ color: tokens.mutedForeground }}>{label}</Text>
          </View>
        ))}
      </View>
      {(section === "now" ? groupPhonePlays(rows) : boardSlice(section, rows)).map((group) => (
        <View key={group.play} style={{ gap: 8 }}>
          <Text style={{ color: tokens.foreground, fontWeight: "600" }}>
            {group.play} · {group.leads.length}
          </Text>
          <Text style={{ color: tokens.mutedForeground }}>{group.why}</Text>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
            {group.leads.map((lead) => (
              <Pressable key={lead.id} onPress={() => setSelectedId(lead.id === selectedId ? null : lead.id)}>
                <Text
                  style={{
                    color: selectedId === lead.id ? "#fff" : tokens.foreground,
                    backgroundColor: selectedId === lead.id ? "#e10600" : tokens.muted,
                    borderRadius: 999,
                    overflow: "hidden",
                    paddingHorizontal: 12,
                    paddingVertical: 8,
                  }}
                >
                  {lead.name}
                </Text>
              </Pressable>
            ))}
          </View>
        </View>
      ))}
      {selected ? (
        <LeadDetail
          lead={selected}
          note={note}
          onNote={setNote}
          onSaveNote={() => {
            if (note.trim()) addNote.run({ id: selected.id, summary: note.trim() });
          }}
          onStage={(next) => move.run({ id: selected.id, stage: next })}
          saving={addNote.pending || move.pending}
        />
      ) : null}
      <View style={{ gap: 10 }}>
        <Text style={{ color: tokens.foreground, fontWeight: "600" }}>{t`Add a lead`}</Text>
        <TextInput onChangeText={setDraftName} placeholder={t`Name`} placeholderTextColor={tokens.mutedForeground} style={field} value={draftName} />
        <TextInput onChangeText={setDraftCompany} placeholder={t`Company`} placeholderTextColor={tokens.mutedForeground} style={field} value={draftCompany} />
        <TextInput autoCapitalize="none" keyboardType="email-address" onChangeText={setDraftEmail} placeholder={t`Email`} placeholderTextColor={tokens.mutedForeground} style={field} value={draftEmail} />
        {addLead.error ? <Text style={{ color: tokens.destructive }}>{addLead.error.message}</Text> : null}
        <NativeActionButton
          disabled={addLead.pending || !draftName.trim()}
          label={addLead.pending ? t`Saving…` : t`Save lead`}
          onPress={() =>
            addLead.run({
              name: draftName.trim(),
              company: draftCompany.trim() || undefined,
              email: draftEmail.trim() || undefined,
            })
          }
        />
      </View>
      {leads.data && rows.length === 0 ? (
        <Text style={{ color: tokens.mutedForeground }}>{t`No leads yet.`}</Text>
      ) : null}
    </ScrollView>
  );
}

function boardSlice(section: BoardSection, leads: CrmLead[]) {
  const active = leads.filter((lead) => lead.stage !== "lost");
  const stale = active.filter((lead) => {
    if (lead.stage !== "replied" && lead.stage !== "meeting" && lead.stage !== "outreach") return false;
    const time = Date.parse(lead.updatedAt);
    return !Number.isNaN(time) && Date.now() - time > 3 * 86_400_000;
  });
  if (section === "workflow") {
    return CRM_STAGES.map((stage) => ({
      play: STAGE_LABEL[stage],
      why: "The stage this lead is in.",
      leads: leads.filter((lead) => lead.stage === stage),
    })).filter((group) => group.leads.length > 0);
  }
  const one: Record<Exclude<BoardSection, "now" | "workflow">, { play: string; why: string; leads: CrmLead[] }> = {
    leads: { play: "Leads", why: "Everyone still open.", leads: active },
    channels: { play: "Channels", why: "A bot reports this channel. Voicemail counts as Call.", leads: [] },
    icps: { play: "ICPs", why: "Tags on a lead are the niche.", leads: active.filter((lead) => lead.tags.length > 0) },
    enrichment: { play: "Enrichment", why: "Missing an email or a phone.", leads: active.filter((lead) => !lead.email || !lead.phone) },
    money: { play: "Sold", why: "Won leads. Yearly targets are not guessed here.", leads: active.filter((lead) => lead.stage === "won") },
    health: { play: "Health", why: "A check is stale when the lead has had no update in 3 days.", leads: stale },
    calls: { play: "Calls", why: "New or qualified leads with a phone number.", leads: active.filter((lead) => (lead.stage === "new" || lead.stage === "qualified") && Boolean(lead.phone)) },
    notes: { play: "Notes", why: "What a person or a bot already wrote.", leads: active.filter((lead) => Boolean(lead.summary)) },
  };
  return [one[section as Exclude<BoardSection, "now" | "workflow">]];
}

function groupPhonePlays(leads: CrmLead[]) {
  const groups = [
    { play: "Answer the reply", why: "They already wrote back.", match: (lead: CrmLead) => lead.stage === "replied" },
    { play: "Prep the meeting", why: "A meeting is the current stage.", match: (lead: CrmLead) => lead.stage === "meeting" },
    { play: "Draft the first note", why: "Email is on file.", match: (lead: CrmLead) => lead.stage === "qualified" || (lead.stage === "new" && Boolean(lead.email)) },
    { play: "Find a way to reach them", why: "No email on file.", match: (lead: CrmLead) => lead.stage === "new" && !lead.email },
    { play: "Check for a reply", why: "Already in outreach.", match: (lead: CrmLead) => lead.stage === "outreach" },
  ];
  return groups
    .map((group) => ({ ...group, leads: leads.filter(group.match) }))
    .filter((group) => group.leads.length > 0);
}

function StageChip({
  current,
  label,
  onPress,
  value,
}: {
  current: string;
  label: string;
  onPress: () => void;
  value: string;
}) {
  const tokens = useMobileTokens();
  const on = current === value;
  return (
    <Pressable onPress={onPress}>
      <Text
        style={{
          color: on ? "#fff" : tokens.foreground,
          backgroundColor: on ? "#e10600" : tokens.muted,
          borderRadius: 999,
          overflow: "hidden",
          paddingHorizontal: 12,
          paddingVertical: 8,
        }}
      >
        {label}
      </Text>
    </Pressable>
  );
}

function LeadDetail({
  lead,
  note,
  onNote,
  onSaveNote,
  onStage,
  saving,
}: {
  lead: CrmLead;
  note: string;
  onNote: (value: string) => void;
  onSaveNote: () => void;
  onStage: (stage: CrmStage) => void;
  saving: boolean;
}) {
  const { t } = useLingui();
  const tokens = useMobileTokens();
  return (
    <View style={{ gap: 10 }}>
      <Text style={{ color: tokens.foreground, fontSize: 18, fontWeight: "600" }}>{lead.name}</Text>
      {[lead.email, lead.phone, lead.website, lead.summary].filter(Boolean).map((line) => (
        <Text key={line} selectable style={{ color: tokens.mutedForeground }}>
          {line}
        </Text>
      ))}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
        {CRM_STAGES.map((item) => (
          <StageChip
            current={lead.stage}
            key={item}
            label={STAGE_LABEL[item]}
            onPress={() => onStage(item)}
            value={item}
          />
        ))}
      </ScrollView>
      <TextInput
        onChangeText={onNote}
        placeholder={t`Add a note`}
        placeholderTextColor={tokens.mutedForeground}
        style={{ color: tokens.foreground, backgroundColor: tokens.muted, borderRadius: 12, padding: 14 }}
        value={note}
      />
      <NativeActionButton disabled={saving || !note.trim()} label={t`Save note`} onPress={onSaveNote} />
    </View>
  );
}
