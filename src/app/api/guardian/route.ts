import { route } from "@/lib/api"; import { createShare } from "@/lib/data";
export const POST = route({ limit: ["guardian", 10, 3600] }, ({ user }) => createShare(user.id, { kind: "guardian", days: 14 }));
