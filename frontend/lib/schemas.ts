import { z } from "zod";

export const loginSchema = z.object({ email: z.string().trim().email("Enter a valid email"), password: z.string().min(1, "Enter your password").max(128) });
export const registerSchema = z.object({
  email: z.string().trim().email("Enter a valid email").max(254),
  username: z.string().regex(/^[a-zA-Z0-9_]{3,40}$/, "Use 3–40 letters, numbers or underscores"),
  password: z.string().min(12, "Use at least 12 characters").max(128),
});
export const repositorySchema = z.object({
  name: z.string().trim().min(1, "Enter a repository name").max(120),
  description: z.string().trim().max(2000, "Maximum 2,000 characters"),
});
export const inviteSchema = z.object({
  user_id: z.string().uuid("Enter a valid user ID"),
  role: z.enum(["COLLABORATOR", "VIEWER"]),
});
export const profileSchema = z.object({
  username: registerSchema.shape.username,
  bio: z.string().max(1000, "Maximum 1,000 characters"),
});
