import { useQuery } from "@tanstack/react-query";
import { useAccount } from "./account";
import { api } from "./api";
import { localTimeZone } from "./options";

/** The zone from the user's profile, or that of the device for visitors. */
export function useTimeZone(): string | undefined {
  const { data } = useAccount();
  const isReady = data?.state === "ready";
  const profile = useQuery({ queryKey: ["profile"], queryFn: api.profile, enabled: isReady });
  if (!data) return undefined;
  if (isReady && !profile.isError) return profile.data?.timeZone;
  return localTimeZone();
}

const formatter = (timeZone: string, options: Intl.DateTimeFormatOptions) => {
  const format = new Intl.DateTimeFormat("en-GB", { ...options, timeZone });
  return (instant: string) => format.format(new Date(instant));
};

export const formatDay = (instant: string, timeZone: string) =>
  formatter(timeZone, { weekday: "short", day: "numeric", month: "short", year: "numeric" })(
    instant,
  );
export const formatTime = (instant: string, timeZone: string) =>
  formatter(timeZone, { hour: "2-digit", minute: "2-digit", hourCycle: "h23" })(instant);
export const formatDateTime = (instant: string, timeZone: string) =>
  `${formatDay(instant, timeZone)}, ${formatTime(instant, timeZone)}`;

/** Minutes after midnight as a clock time, up to 24:00. */
export const clockTime = (minute: number) =>
  `${String(Math.floor(minute / 60)).padStart(2, "0")}:${String(minute % 60).padStart(2, "0")}`;
