import { Trans, useLingui } from "@lingui/react/macro";
import type { Group } from "@rakazo/contracts";
import { TEAM_ROLES } from "@rakazo/core";
import {
  Button,
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@rakazo/ui-web";
import { useState } from "react";
import { useSave } from "../../../lib/query/query";
import { errorText } from "../../../lib/query/user-error";

/** Pick roles. The server builds one bot each and puts them in one group chat. */
export function TeamBotDialog({
  onCancel,
  onCreated,
}: {
  onCancel: () => void;
  onCreated: (group: Group) => void;
}) {
  const { t } = useLingui();
  const [picked, setPicked] = useState<string[]>([]);
  const save = useSave({
    save: async (roleIds: string[], rpc) => {
      const created = await rpc.bots.createTeam({ roleIds });
      onCreated(created.group);
    },
    closesScreen: true,
  });
  function toggle(id: string) {
    setPicked((current) => {
      if (current.includes(id)) return current.filter((item) => item !== id);
      if (current.length >= 10) return current;
      return [...current, id];
    });
  }
  return (
    <Dialog open onOpenChange={(open) => !open && onCancel()}>
      <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>
            <Trans>Create team</Trans>
          </DialogTitle>
        </DialogHeader>
        <p className="text-sm text-muted-foreground">
          <Trans>
            Pick at least two roles. Each one becomes a bot in a group chat, using the apps already
            connected. A missing app is named in that chat.
          </Trans>
        </p>
        <div className="flex flex-wrap gap-2">
          {TEAM_ROLES.map((role) => {
            const on = picked.includes(role.id);
            return (
              <Button
                key={role.id}
                type="button"
                variant={on ? "default" : "ghost"}
                aria-pressed={on}
                onClick={() => toggle(role.id)}
              >
                {role.title}
              </Button>
            );
          })}
        </div>
        <p className="text-sm text-muted-foreground">
          {t`${picked.length} selected. Use 👍 and 👎 in the chat. The lead reviews them each night.`}
        </p>
        {save.error ? <p className="text-sm text-destructive">{errorText(save.error)}</p> : null}
        <DialogFooter>
          <Button type="button" variant="ghost" onClick={onCancel}>
            <Trans>Cancel</Trans>
          </Button>
          <Button
            type="button"
            disabled={picked.length < 2 || save.pending}
            onClick={() => void save.run(picked)}
          >
            <Trans>Create team</Trans>
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
