# InteractiveBook configuration unification

**Goal:** Make reusable artwork settings from the existing Storybook examples available across cover styles while preserving current behavior.

**Architecture:** Keep the existing independent cover, binding, reading and jacket props. Add shared surface-background options at their corresponding boundaries; individual source faces and binding pages can override the reading background. Migrate the illustrated Storybook example away from internal selectors where these options apply. Existing styles and explicit props retain precedence.

**Checks:** Verify defaults and overrides, both jacket flaps, source-face pagination and live updates, then run component tests, library type checking and targeted Storybook browser checks where available.

1. Extend page, binding-page, jacket and spine configuration without changing defaults.
2. Route the same surface configuration to the CSS and WebGL render paths.
3. Migrate representative Storybook configuration and document the precedence and examples.
4. Verify combinations across cover styles and reading modes, including rerenders.
