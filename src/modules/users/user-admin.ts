// The contract path for `UserAdmin` (pair contract 3.4). The interface and the factory live in
// `user-admin.factory.ts`; the instance is built in `index.ts`, the module's composition root.
// Splitting them keeps the import graph free of cycles while this path still exports all three.
export type { UserAdmin, UserAdminDeps } from './user-admin.factory.js';
export { createUserAdmin } from './user-admin.factory.js';
export { userAdmin } from './index.js';
