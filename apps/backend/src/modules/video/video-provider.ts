import type { BookingParty } from "@mschools/constants";

/**
 * The parameters that a future video service will work with. Nothing implements or
 * calls this yet: video is outside the initial release, and bookings show no link.
 * docs/DATABASE_SCHEMA.md, section 9, describes the steps for adding a service.
 */
export interface VideoProvider {
  /** Stored with each session, so sessions of an earlier service stay recognisable. */
  readonly name: string;
  createSession(request: VideoSessionRequest): Promise<VideoSession>;
  /** A personal link. Create one when a participant joins, and never store it. */
  createJoinLink(request: JoinRequest): Promise<{ url: string; expiresAt: Date }>;
  /** Must succeed for sessions that are already closed. */
  closeSession(sessionId: string): Promise<void>;
  getAttendance(sessionId: string): Promise<VideoAttendance[]>;
}

export interface VideoParticipant {
  userId: string;
  displayName: string;
  party: BookingParty;
}

export interface VideoSessionRequest {
  /** One session for each booking. Also makes a repeated request safe. */
  bookingId: string;
  title: string;
  startsAt: Date;
  endsAt: Date;
  participants: VideoParticipant[];
  /** Only with the consent of everyone in the lesson. */
  allowRecording: boolean;
}

export interface VideoSession {
  /** The service's own ID for the session. */
  sessionId: string;
}

export interface JoinRequest {
  sessionId: string;
  participant: VideoParticipant;
  expiresAt: Date;
}

export interface VideoAttendance {
  userId: string;
  joinedAt: Date;
  leftAt: Date | null;
}
