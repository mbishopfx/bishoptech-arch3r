import { Trans, useLingui } from "@lingui/react/macro";
import type { Bot } from "@rakazo/contracts";
import {
  Button,
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Field,
  FieldLabel,
  Textarea,
} from "@rakazo/ui-web";
import { useId, useState } from "react";
import { useSave } from "../../../lib/query/query";
import { errorText } from "../../../lib/query/user-error";

/** Asks for a goal, then builds a bot and three paused routines from what is already connected. */
export function GoalBotDialog({
  onCancel,
  onCreated,
}: {
  onCancel: () => void;
  onCreated: (bot: Bot) => void;
}) {
  const { t } = useLingui();
  const goalId = useId();
  const [goal, setGoal] = useState("");
  const save = useSave({
    save: async (text: string, rpc) => {
      const created = await rpc.bots.createFromGoal({ goal: text });
      onCreated(created.bot);
    },
    closesScreen: true,
  });
  return (
    <Dialog open onOpenChange={(open) => !open && onCancel()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>
            <Trans>Start from a goal</Trans>
          </DialogTitle>
        </DialogHeader>
        <Field>
          <FieldLabel htmlFor={goalId}>
            <Trans>What should this bot work toward?</Trans>
          </FieldLabel>
          <Textarea
            id={goalId}
            value={goal}
            rows={4}
            maxLength={500}
            placeholder={t`We want this one for outreach`}
            onChange={(event) => setGoal(event.target.value)}
          />
        </Field>
        <p className="text-sm text-muted-foreground">
          <Trans>
            It reads the apps, connectors, and vault logins already connected, then adds three paused
            routines. Nothing is sent until you turn a routine on.
          </Trans>
        </p>
        {save.error ? <p className="text-sm text-destructive">{errorText(save.error)}</p> : null}
        <DialogFooter>
          <Button type="button" variant="ghost" onClick={onCancel}>
            <Trans>Cancel</Trans>
          </Button>
          <Button
            type="button"
            disabled={goal.trim().length < 3 || save.pending}
            onClick={() => void save.run(goal.trim())}
          >
            <Trans>Create bot</Trans>
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
