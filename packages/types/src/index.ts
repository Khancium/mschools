import type { Role } from "@mschools/constants";

export type {
  BookingStatus,
  CourseStatus,
  Role,
  TutorApplicationStatus,
} from "@mschools/constants";

export interface ApiSuccess<T> {
  data: T;
}

export interface PageMeta {
  page: number;
  pageSize: number;
  total: number;
}

export interface ApiPage<T> {
  data: T[];
  meta: PageMeta;
}

export interface ApiErrorBody {
  error: {
    code: string;
    message: string;
    details?: unknown;
  };
}

export interface HealthStatus {
  status: "ok";
}

export interface CurrentAccount {
  id: string;
  email: string | null;
  roles: Role[];
  permissions: string[];
}
