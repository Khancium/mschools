import base from "@mschools/config/eslint";
import nextVitals from "eslint-config-next/core-web-vitals";

const config = [
  ...nextVitals,
  ...base,
  {
    // The web app is an API client: it must never reach the database itself.
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              group: [
                "@mschools/database",
                "@mschools/database/*",
                "drizzle-orm",
                "drizzle-orm/*",
                "pg",
                "postgres",
              ],
              message: "Use @mschools/api-client. Only the backend accesses the database.",
            },
          ],
        },
      ],
    },
  },
];

export default config;
