"use client";

import type { PlatformSetting } from "@mschools/types";
import type { PlatformSettingKey } from "@mschools/validation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { AccountArea } from "@/components/account-area";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { InputField } from "@/components/ui/field";
import { Loading, Message } from "@/components/ui/message";
import { api, errorMessage } from "@/lib/api";

const settingsKey = ["admin", "settings"];

/** People think in percent and hours. The platform stores whole basis points and minutes. */
const display: Record<PlatformSettingKey, { title: string; unit: string; factor: number }> = {
  "pricing.markup_bps": { title: "Platform markup", unit: "percent", factor: 100 },
  "booking.cancellation_notice_minutes": {
    title: "Cancellation notice",
    unit: "hours",
    factor: 60,
  },
};

export default function SettingsPage() {
  return (
    <AccountArea title="Platform settings" permission="settings.manage">
      {() => <Settings />}
    </AccountArea>
  );
}

function Settings() {
  const { data, error } = useQuery({ queryKey: settingsKey, queryFn: api.admin.settings });
  if (error) return <Message tone="error">{errorMessage(error)}</Message>;
  if (!data) return <Loading />;
  return data.map((setting) => <Setting key={setting.key} setting={setting} />);
}

function Setting({ setting }: { setting: PlatformSetting }) {
  const queryClient = useQueryClient();
  const { title, unit, factor } = display[setting.key as PlatformSettingKey] ?? {
    title: setting.key,
    unit: "value",
    factor: 1,
  };
  const [text, setText] = useState(String(setting.value / factor));
  const save = useMutation({
    mutationFn: () => api.admin.updateSetting(setting.key, Math.round(Number(text) * factor)),
    onSuccess: (saved) => {
      setText(String(saved.value / factor));
      return queryClient.invalidateQueries({ queryKey: settingsKey });
    },
  });
  return (
    <Card title={title} description={setting.description}>
      <div className="flex flex-wrap items-end gap-3">
        <InputField
          label={`${title} (${unit})`}
          type="number"
          min={0}
          step="any"
          value={text}
          disabled={!setting.editable}
          onChange={(event) => {
            save.reset();
            setText(event.target.value);
          }}
        />
        {setting.editable && (
          <Button disabled={text.trim() === "" || save.isPending} onClick={() => save.mutate()}>
            Save
          </Button>
        )}
      </div>
      {!setting.editable && (
        <p className="text-sm text-muted-foreground">Only a superadmin can change this.</p>
      )}
      {save.error && <Message tone="error">{errorMessage(save.error)}</Message>}
      {save.isSuccess && <Message tone="success">Saved.</Message>}
    </Card>
  );
}
