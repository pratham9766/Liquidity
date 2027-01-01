"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useQueryClient } from "@tanstack/react-query";
import { FolderPlus, Plus, Send } from "lucide-react";
import { z } from "zod";
import { api } from "@/lib/api";
import { keys } from "@/lib/queries";
import { inviteSchema, repositorySchema } from "@/lib/schemas";
import { Dialog, ErrorNotice } from "./ui";

export function CreateRepository({ subtle = false }: { subtle?: boolean }) {
  const [open, setOpen] = useState(false);
  const router = useRouter();
  const client = useQueryClient();
  const [error, setError] = useState<unknown>(null);
  const form = useForm<z.infer<typeof repositorySchema>>({ resolver: zodResolver(repositorySchema), defaultValues: { name: "", description: "" } });
  function close() { setOpen(false); setError(null); form.reset(); }
  async function submit(values: z.infer<typeof repositorySchema>) {
    try {
      const repo = await api.createRepository(values.name, values.description);
      void client.invalidateQueries({ queryKey: keys.repos });
      close(); router.push(`/repositories/${repo.id}`);
    } catch (err) { setError(err); }
  }
  return <><button className={`button ${subtle ? "secondary" : "primary"}`} onClick={() => setOpen(true)}>
    {subtle ? <Plus size={17} /> : <FolderPlus size={17} />} New repository</button>
    {open && <Dialog title="Create repository" description="Create a private space for your strategy research." close={close}>
      {error ? <ErrorNotice error={error} /> : null}
      <form className="form-stack" onSubmit={form.handleSubmit(submit)} noValidate>
        <label className="field">Repository name<input autoFocus placeholder="e.g. EURUSD research" {...form.register("name")} />
          <small className="field-error">{form.formState.errors.name?.message}</small></label>
        <label className="field">Description <span className="optional">Optional</span><textarea rows={3} placeholder="What will you research here?" {...form.register("description")} />
          <small className="field-error">{form.formState.errors.description?.message}</small></label>
        <div className="dialog-actions"><button type="button" className="button secondary" onClick={close}>Cancel</button>
          <button className="button primary" disabled={form.formState.isSubmitting}>Create repository</button></div>
      </form>
    </Dialog>}</>;
}

export function InviteMember({ id }: { id: string }) {
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [success, setSuccess] = useState(false);
  const form = useForm<z.infer<typeof inviteSchema>>({ resolver: zodResolver(inviteSchema), defaultValues: { user_id: "", role: "VIEWER" } });
  async function submit(values: z.infer<typeof inviteSchema>) {
    try {
      await api.invite(id, values.user_id, values.role);
      setOpen(false); setSuccess(true); setError(null); form.reset();
    } catch (err) { setError(err); }
  }
  function close() { setOpen(false); setError(null); form.reset(); }
  return <><button className="button secondary" onClick={() => { setSuccess(false); setOpen(true); }}><Send size={16} /> Invite member</button>
    {success && <span className="inline-success" role="status">Invitation sent</span>}
    {open && <Dialog title="Invite a member" description="Enter the registered user ID from their profile settings." close={close}>
      {error ? <ErrorNotice error={error} /> : null}
      <form className="form-stack" onSubmit={form.handleSubmit(submit)} noValidate>
        <label className="field">User ID<input autoFocus placeholder="User UUID" {...form.register("user_id")} />
          <small className="field-error">{form.formState.errors.user_id?.message}</small></label>
        <label className="field">Role<select {...form.register("role")}><option value="VIEWER">Viewer</option><option value="COLLABORATOR">Collaborator</option></select></label>
        <div className="dialog-actions"><button className="button secondary" type="button" onClick={close}>Cancel</button>
          <button className="button primary" disabled={form.formState.isSubmitting}>Send invitation</button></div>
      </form>
    </Dialog>}</>;
}
