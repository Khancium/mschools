interface Issues {
  issues: { path: PropertyKey[]; message: string }[];
}

/** The first message for each field, by its path, such as "education.0.title". */
export function problemsOf(error: Issues | undefined): Record<string, string> {
  const problems: Record<string, string> = {};
  for (const { path, message } of error?.issues ?? []) problems[path.join(".")] ??= message;
  return problems;
}
