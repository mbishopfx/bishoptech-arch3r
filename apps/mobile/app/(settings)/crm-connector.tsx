import { useLingui } from "@lingui/react/macro";
import * as Clipboard from "expo-clipboard";
import * as SecureStore from "expo-secure-store";
import { useEffect, useState } from "react";
import { Alert, Text } from "react-native";
import { NativeActionButton } from "../../components/native/native-action-button";
import { SettingsGroup } from "../../components/settings/settings-group";
import { SettingsScreen } from "../../components/settings/settings-screen";
import { useMobileTokens } from "../../lib/native/native";
import { useSave } from "../../lib/query/query";

const TOKEN_KEY = "arch3r.crmConnectorToken";
const CONNECTOR_URL = "https://www.arch3rai.com/api/mcp/crm";
const MEMORY_URL = "https://bot.arch3rai.com/api/mcp/memory";

export default function CrmConnectorSettings() {
  const { t } = useLingui();
  const tokens = useMobileTokens();
  const [token, setToken] = useState<string | null>(null);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    void SecureStore.getItemAsync(TOKEN_KEY).then((saved) => {
      setToken(saved);
      setReady(true);
    });
  }, []);
  const issue = useSave({
    sensitive: true,
    save: async (_input: undefined, send) => {
      const issued = await send("crm/mcpToken");
      await SecureStore.setItemAsync(TOKEN_KEY, issued.token);
      return issued.token;
    },
    onSaved: (issued) => setToken(issued),
    onFailed: () => Alert.alert(t`CRM connector`, t`Could not create a connector token.`),
  });

  async function copy(value: string) {
    await Clipboard.setStringAsync(value);
    Alert.alert(t`Copied`);
  }

  return (
    <SettingsScreen>
      <SettingsGroup label={t`Connector URL`}>
        <Text selectable style={{ color: tokens.foreground, padding: 16 }}>
          {CONNECTOR_URL}
        </Text>
      </SettingsGroup>
      <SettingsGroup label={t`Shared memory URL`}>
        <Text selectable style={{ color: tokens.foreground, padding: 16 }}>
          {MEMORY_URL}
        </Text>
      </SettingsGroup>
      <SettingsGroup
        label={t`Memory install prompt`}
        footer={t`Tell every connected agent to send this author on writes.`}
      >
        <Text selectable style={{ color: tokens.foreground, padding: 16 }}>
          {t`On every write_memory and cache_put, set author to your agent name. A write without author is rejected.`}
        </Text>
      </SettingsGroup>
      {ready && token ? (
        <SettingsGroup label={t`Bearer token`} footer={t`Paste this into Grokbot or any custom MCP connection.`}>
          <Text selectable style={{ color: tokens.foreground, padding: 16 }}>
            {token}
          </Text>
        </SettingsGroup>
      ) : null}
      {ready && token ? <NativeActionButton label={t`Copy token`} onPress={() => void copy(token)} /> : null}
      <NativeActionButton
        disabled={!ready || issue.pending}
        label={
          issue.pending
            ? t`Creating…`
            : token
              ? t`Replace token`
              : t`Create connector token`
        }
        onPress={() => issue.run(undefined)}
        prominence={token ? "secondary" : undefined}
      />
    </SettingsScreen>
  );
}
