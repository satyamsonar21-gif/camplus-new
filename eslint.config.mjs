import coreWebVitals from "eslint-config-next/core-web-vitals";
import typescript from "eslint-config-next/typescript";
import { createConfig, recommended } from "eslint-plugin-boundaries/config";

const FORBIDDEN_RAW_DB_DRIVERS = [
  { name: "pg", message: "ADR-001 prohibits raw PostgreSQL drivers in application code; use @supabase/ssr + PostgREST/RPC." },
  { name: "pg-pool", message: "ADR-001 prohibits raw PostgreSQL pools; use @supabase/ssr + PostgREST/RPC." },
  { name: "postgres", message: "ADR-001 prohibits raw PostgreSQL clients; use @supabase/ssr + PostgREST/RPC." },
  { name: "@electric-sql/pglite", message: "TC-09 / TRD Sec 12 strictly prohibits PGlite in application runtime." },
];

const boundariesConfig = createConfig({
  settings: {
    ...recommended.settings,
    "boundaries/include": ["src/**/*", "tests/**/*"],
    "boundaries/ignore": ["src/proxy.ts"],
    "boundaries/elements": [
      { type: "app", pattern: "src/app" },
      { type: "presentation-shared", pattern: "src/presentation" },
      { type: "module-domain", pattern: "src/modules/*/domain", capture: ["module"] },
      { type: "module-application", pattern: "src/modules/*/application", capture: ["module"] },
      { type: "module-infrastructure", pattern: "src/modules/*/infrastructure", capture: ["module"] },
      { type: "module-presentation", pattern: "src/modules/*/presentation", capture: ["module"] },
      { type: "module-public", pattern: "src/modules/*", capture: ["module"] },
      { type: "shared-domain", pattern: "src/shared/domain" },
      { type: "shared-application", pattern: "src/shared/application" },
      { type: "composition", pattern: "src/shared/infrastructure/composition" },
      { type: "shared-infrastructure", pattern: "src/shared/infrastructure" },
      { type: "shared-presentation", pattern: "src/shared/presentation" },
      { type: "shared-compat", pattern: "src/shared/{config,types}" },
      { type: "tests", pattern: "tests" },
    ],
  },
  rules: {
    ...recommended.rules,
    "boundaries/no-unknown-dependencies": "error",
    "boundaries/no-unknown-files": "error",
    "boundaries/dependencies": [
      "error",
      {
        default: "disallow",
        policies: [
          {
            from: { element: { type: "shared-domain" } },
            allow: { to: { element: { type: "shared-domain" } } },
          },
          {
            from: { element: { type: "shared-application" } },
            allow: { to: { element: { types: ["shared-domain", "shared-application"] } } },
          },
          {
            from: { element: { type: "shared-infrastructure" } },
            allow: {
              to: {
                element: {
                  types: ["shared-domain", "shared-application", "shared-infrastructure", "shared-compat"],
                },
              },
            },
          },
          {
            from: { element: { type: "composition" } },
            allow: {
              to: {
                element: {
                  types: [
                    "shared-domain",
                    "shared-application",
                    "shared-infrastructure",
                    "composition",
                    "module-public",
                    "module-domain",
                    "module-application",
                    "module-infrastructure",
                  ],
                },
              },
            },
          },
          {
            from: { element: { type: "shared-presentation" } },
            allow: {
              to: { element: { types: ["shared-domain", "shared-application", "shared-presentation"] } },
            },
          },
          {
            from: { element: { type: "shared-compat" } },
            allow: {
              to: {
                element: { types: ["shared-domain", "shared-infrastructure", "shared-compat"] },
              },
            },
          },
          {
            from: { element: { type: "module-domain" } },
            allow: [
              { to: { element: { type: "shared-domain" } } },
              {
                to: {
                  element: {
                    type: "module-domain",
                    captured: { module: "{{ from.module }}" },
                  },
                },
              },
            ],
          },
          // Base module-application rule: own domain/application + shared domain/application
          {
            from: { element: { type: "module-application" } },
            allow: [
              { to: { element: { types: ["shared-domain", "shared-application"] } } },
              {
                to: {
                  element: {
                    types: ["module-domain", "module-application"],
                    captured: { module: "{{ from.module }}" },
                  },
                },
              },
            ],
          },
          // Acyclic cross-module DAG policies (Phase 0 Adjustment #1 locked in: administration does NOT depend on notifications)
          {
            from: { element: { type: "module-application", captured: { module: "notifications" } } },
            allow: { to: { element: { type: "module-public", captured: { module: ["identity", "administration"] } } } },
          },
          {
            from: { element: { type: "module-application", captured: { module: "administration" } } },
            allow: { to: { element: { type: "module-public", captured: { module: "identity" } } } },
          },
          {
            from: { element: { type: "module-application", captured: { module: "complaints" } } },
            allow: {
              to: {
                element: {
                  type: "module-public",
                  captured: { module: ["identity", "administration", "notifications"] },
                },
              },
            },
          },
          {
            from: { element: { type: "module-application", captured: { module: "assignments" } } },
            allow: {
              to: {
                element: {
                  type: "module-public",
                  captured: { module: ["identity", "complaints", "administration", "notifications"] },
                },
              },
            },
          },
          {
            from: { element: { type: "module-application", captured: { module: "escalations" } } },
            allow: {
              to: {
                element: {
                  type: "module-public",
                  captured: { module: ["identity", "complaints", "administration", "notifications"] },
                },
              },
            },
          },
          {
            from: { element: { type: "module-application", captured: { module: "attachments" } } },
            allow: {
              to: {
                element: {
                  type: "module-public",
                  captured: { module: ["identity", "complaints"] },
                },
              },
            },
          },
          {
            from: { element: { type: "module-application", captured: { module: "analytics" } } },
            allow: {
              to: {
                element: {
                  type: "module-public",
                  captured: { module: ["identity", "administration"] },
                },
              },
            },
          },
          {
            from: { element: { type: "module-infrastructure" } },
            allow: [
              {
                to: {
                  element: {
                    types: ["shared-domain", "shared-application", "shared-infrastructure"],
                  },
                },
              },
              {
                to: {
                  element: {
                    types: ["module-domain", "module-application", "module-infrastructure"],
                    captured: { module: "{{ from.module }}" },
                  },
                },
              },
            ],
          },
          {
            from: { element: { type: "module-presentation" } },
            allow: [
              {
                to: {
                  element: {
                    types: [
                      "shared-domain",
                      "shared-application",
                      "shared-presentation",
                      "presentation-shared",
                    ],
                  },
                },
              },
              {
                to: {
                  element: {
                    types: ["module-domain", "module-application", "module-presentation"],
                    captured: { module: "{{ from.module }}" },
                  },
                },
              },
            ],
          },
          {
            from: { element: { type: "module-public" } },
            allow: [
              { to: { element: { types: ["shared-domain", "shared-application"] } } },
              {
                to: {
                  element: {
                    types: ["module-domain", "module-application"],
                    captured: { module: "{{ from.module }}" },
                  },
                },
              },
            ],
          },
          {
            from: { element: { type: "presentation-shared" } },
            allow: {
              to: {
                element: {
                  types: [
                    "shared-domain",
                    "shared-application",
                    "shared-presentation",
                    "presentation-shared",
                  ],
                },
              },
            },
          },
          {
            from: { element: { type: "app" } },
            allow: {
              to: {
                element: {
                  types: [
                    "app",
                    "presentation-shared",
                    "shared-domain",
                    "shared-application",
                    "shared-presentation",
                    "shared-compat",
                    "composition",
                    "module-public",
                    "module-presentation",
                  ],
                },
              },
            },
          },
          {
            from: { element: { type: "tests" } },
            allow: {
              to: {
                element: {
                  types: [
                    "app",
                    "presentation-shared",
                    "module-public",
                    "module-domain",
                    "module-application",
                    "module-infrastructure",
                    "module-presentation",
                    "shared-domain",
                    "shared-application",
                    "shared-infrastructure",
                    "composition",
                    "shared-presentation",
                    "shared-compat",
                    "tests",
                  ],
                },
              },
            },
          },
        ],
      },
    ],
  },
});

const eslintConfig = [
  ...coreWebVitals,
  ...typescript,
  boundariesConfig,
  // Disjoint external-package & layer guardrails (never overlap globs on no-restricted-imports)
  {
    files: ["src/modules/*/domain/**/*.ts", "src/shared/domain/**/*.ts"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          paths: [
            ...FORBIDDEN_RAW_DB_DRIVERS,
            { name: "react", message: "Domain layer must have ZERO React imports." },
            { name: "react-dom", message: "Domain layer must have ZERO React DOM imports." },
            { name: "next", message: "Domain layer must have ZERO Next.js imports." },
            { name: "zod", message: "Domain layer must remain pure TypeScript; place Zod schemas in application/." },
            { name: "server-only", message: "Domain layer must remain framework-independent." },
          ],
          patterns: [
            { group: ["next/*"], message: "Domain layer must have ZERO Next.js imports." },
            { group: ["react/*"], message: "Domain layer must have ZERO React imports." },
            { group: ["@supabase/*"], message: "Domain layer must have ZERO Supabase imports." },
            {
              group: [
                "@/app/*",
                "@/presentation/*",
                "@/shared/application*",
                "@/shared/infrastructure*",
                "@/shared/presentation*",
                "@/modules/*",
              ],
              message: "Domain layer cannot import outer layers or cross-module boundaries.",
            },
          ],
        },
      ],
    },
  },
  {
    files: ["src/modules/*/application/**/*.ts", "src/shared/application/**/*.ts"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          paths: [
            ...FORBIDDEN_RAW_DB_DRIVERS,
            { name: "react", message: "Application layer must not import React." },
            { name: "react-dom", message: "Application layer must not import React DOM." },
            { name: "next", message: "Application layer must not import Next.js." },
            { name: "server-only", message: "Application layer must remain runtime-agnostic." },
          ],
          patterns: [
            { group: ["next/*"], message: "Application layer must not import Next.js." },
            { group: ["react/*"], message: "Application layer must not import React." },
            { group: ["@supabase/*"], message: "Application layer must not import Supabase SDK directly; use repository ports." },
            {
              group: [
                "@/app/*",
                "@/presentation/*",
                "@/shared/infrastructure*",
                "@/shared/presentation*",
                "@/modules/*/infrastructure*",
                "@/modules/*/presentation*",
                "@/modules/*/*/**",
              ],
              message: "Application layer cannot import infrastructure, presentation, or deep cross-module paths.",
            },
          ],
        },
      ],
    },
  },
  {
    files: ["src/modules/*/infrastructure/**/*.ts", "src/shared/infrastructure/**/*.ts"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          paths: FORBIDDEN_RAW_DB_DRIVERS,
          patterns: [
            {
              group: ["@/app/*", "@/presentation/*", "@/shared/presentation*", "@/modules/*/presentation*"],
              message: "Infrastructure layer must not import presentation layer modules.",
            },
          ],
        },
      ],
    },
  },
  {
    files: ["src/proxy.ts"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          paths: [
            ...FORBIDDEN_RAW_DB_DRIVERS,
            { name: "server-only", message: "Proxy must not import server-only privileged clients." },
          ],
          patterns: [
            { group: ["@supabase/*"], message: "Proxy must delegate session refresh through @/shared/infrastructure." },
            {
              group: [
                "@/modules/*/infrastructure*",
                "@/shared/infrastructure/supabase/service-role*",
              ],
              message: "Proxy must never import module infrastructure or service-role clients.",
            },
          ],
        },
      ],
    },
  },
  {
    files: [
      "src/app/**/*.{ts,tsx}",
      "src/presentation/**/*.{ts,tsx}",
      "src/shared/presentation/**/*.{ts,tsx}",
      "src/modules/*/presentation/**/*.{ts,tsx}",
    ],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          paths: [
            ...FORBIDDEN_RAW_DB_DRIVERS,
            { name: "server-only", message: "Presentation files must not import server-only privileged clients." },
          ],
          patterns: [
            { group: ["@supabase/*"], message: "Presentation must not import @supabase/* directly; call server actions/use cases." },
            {
              group: [
                "@/modules/*/infrastructure*",
                "@/shared/infrastructure/supabase/service-role*",
              ],
              message: "Presentation must never import module infrastructure or service-role clients.",
            },
          ],
        },
      ],
    },
  },
  {
    files: ["src/modules/*/index.ts", "src/shared/config/**/*.ts", "src/shared/types/**/*.ts"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          paths: FORBIDDEN_RAW_DB_DRIVERS,
        },
      ],
    },
  },
  {
    ignores: [
      ".next/**",
      "out/**",
      "build/**",
      "dist/**",
      "node_modules/**",
      "next-env.d.ts",
      "e2e-screenshots/**",
      "playwright-report/**",
      "test-results/**",
    ],
  },
];

export default eslintConfig;
