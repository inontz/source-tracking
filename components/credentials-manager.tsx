'use client'

import { useEffect, useState } from 'react'
import { KeyRound, Pencil, Plus, Server, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { GithubIcon, GitlabIcon } from '@/components/brand'
import { Badge } from '@/components/ui/confluence/badge'
import { Button } from '@/components/ui/confluence/button'
import { Card, CardContent, CardHeader } from '@/components/ui/confluence/card'
import { EmptyState } from '@/components/ui/confluence/empty-state'
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from '@/components/ui/dialog'
import {
  Field, FieldDescription, FieldGroup, FieldLabel, FieldLegend, FieldSet,
} from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { api } from '@/lib/api-client'
import type { Credential, CredentialProvider } from '@/lib/types'

type AuthMethod = 'token' | 'oauth' | 'password'

type FormState = {
  provider: CredentialProvider | null
  method: AuthMethod
  name: string
  baseUrl: string
  token: string
  clientId: string
  clientSecret: string
  username: string
  password: string
  headers: string
}

const EMPTY: FormState = {
  provider: null, method: 'token', name: '', baseUrl: '', token: '',
  clientId: '', clientSecret: '', username: '', password: '', headers: '',
}

const BUILTIN: Record<'gitlab' | 'github', { label: string; baseUrl: string }> = {
  gitlab: { label: 'GitLab', baseUrl: 'https://gitlab.com' },
  github: { label: 'GitHub', baseUrl: 'https://github.com' },
}

export function CredentialsManager() {
  const [items, setItems] = useState<Credential[]>([])
  const [loading, setLoading] = useState(true)
  const [open, setOpen] = useState(false)
  const [editing, setEditing] = useState<Credential | null>(null)
  const [form, setForm] = useState<FormState>(EMPTY)
  const [saving, setSaving] = useState(false)

  const load = async () => {
    try {
      const data = await api.credentials()
      setItems(data.credentials)
    } catch (e: any) {
      toast.error(e?.message || 'โหลด credentials ไม่สำเร็จ')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { load() }, [])

  const isCustom = form.provider === 'custom'

  function startCreate() {
    setEditing(null)
    setForm(EMPTY)
    setOpen(true)
  }

  function startEdit(item: Credential) {
    setEditing(item)
    setForm({
      provider: item.provider,
      method: item.kind === 'oauth' || item.kind === 'password' ? item.kind : 'token',
      name: item.name,
      baseUrl: item.base_url,
      token: '',
      clientId: item.client_id ?? '',
      clientSecret: '',
      username: item.username ?? '',
      password: '',
      headers: '',
    })
    setOpen(true)
  }

  function pickProvider(provider: CredentialProvider) {
    setForm((prev) => ({
      ...prev,
      provider,
      name: provider === 'custom' ? prev.name : BUILTIN[provider].label,
      baseUrl: provider === 'custom' ? prev.baseUrl : BUILTIN[provider].baseUrl,
    }))
  }

  async function save(event: React.FormEvent) {
    event.preventDefault()
    if (!form.provider) {
      toast.error('เลือก provider ก่อน')
      return
    }
    setSaving(true)
    try {
      const builtin = form.provider === 'custom' ? null : BUILTIN[form.provider]
      const body = {
        name: builtin ? builtin.label : form.name,
        baseUrl: builtin ? builtin.baseUrl : form.baseUrl,
        kind: form.method,
        provider: form.provider,
        username: form.method === 'password' ? form.username : null,
        token: form.method === 'password' ? form.password : form.token,
        clientId: form.method === 'oauth' ? form.clientId : null,
        clientSecret: form.method === 'oauth' ? form.clientSecret : null,
        headers: isCustom ? form.headers || null : null,
      }
      if (editing) await api.updateCredential(editing.id, body)
      else await api.createCredential(body)
      toast.success(editing ? 'อัปเดต credential แล้ว' : 'เพิ่ม credential แล้ว')
      setOpen(false)
      await load()
    } catch (e: any) {
      toast.error(e?.message || 'บันทึกไม่สำเร็จ')
    } finally {
      setSaving(false)
    }
  }

  async function remove(item: Credential) {
    if (!confirm(`ลบ credential "${item.name}"?`)) return
    try {
      await api.deleteCredential(item.id)
      toast.success('ลบแล้ว')
      await load()
    } catch (e: any) {
      toast.error(e?.message || 'ลบไม่สำเร็จ')
    }
  }

  const tokenRequired = form.method === 'token' && !editing?.hasToken
  const secretRequired = form.method === 'oauth' && !editing?.hasClientSecret
  const passwordRequired = form.method === 'password' && !editing?.hasToken

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="flex flex-col gap-1">
          <h1 className="text-2xl font-semibold tracking-tight">Git</h1>
          <p className="text-sm text-muted-foreground">
            รวม OAuth, token และ self-hosted host ไว้ที่เดียว — workflow จะเลือกใช้ตัวที่ base URL ตรงกับ repo
          </p>
        </div>
        {items.length > 0 ? (
          <Button icon={<Plus />} onClick={startCreate}>เพิ่ม credential</Button>
        ) : null}
      </div>

      {loading ? (
        <Card><CardContent><div className="h-24 animate-pulse rounded-md bg-muted" /></CardContent></Card>
      ) : items.length === 0 ? (
        <Card>
          <EmptyState
            icon={<KeyRound />}
            title="ยังไม่มี credential"
            text="เพิ่ม GitLab/GitHub OAuth หรือ token สำหรับ self-hosted host ของคุณ"
            action={<Button size="sm" icon={<Plus />} onClick={startCreate}>เพิ่ม credential</Button>}
          />
        </Card>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {items.map((item) => (
            <Card key={item.id}>
              <CardHeader
                title={item.name}
                description={item.base_url}
                icon={item.provider === 'gitlab' ? <GitlabIcon /> : item.provider === 'github' ? <GithubIcon /> : <Server />}
                action={
                  <div className="flex gap-1">
                    <Button size="sm" variant="ghost" icon={<Pencil />} onClick={() => startEdit(item)} aria-label="แก้ไข" />
                    <Button size="sm" variant="ghost" icon={<Trash2 />} onClick={() => remove(item)} aria-label="ลบ" />
                  </div>
                }
              />
              <CardContent className="flex flex-wrap gap-2">
                <Badge tone="info">{item.kind === 'password' ? 'username/password' : item.kind}</Badge>
                <Badge tone="neutral">{item.provider}</Badge>
                {item.hasToken ? <Badge tone="success" dot>secret</Badge> : null}
                {item.hasClientSecret ? <Badge tone="success" dot>client secret</Badge> : null}
                {item.headerKeys.length > 0 ? <Badge tone="neutral">headers: {item.headerKeys.join(', ')}</Badge> : null}
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[85dvh] overflow-y-auto sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>{editing ? 'แก้ไข credential' : 'เพิ่ม credential'}</DialogTitle>
            <DialogDescription>เลือก provider ก่อน แล้วจึงกรอกรายละเอียดตามวิธียืนยันตัวตน</DialogDescription>
          </DialogHeader>
          <form onSubmit={save} className="flex flex-col gap-4">
            <FieldSet>
              <FieldLegend>Provider</FieldLegend>
              <ToggleGroup
                value={form.provider ? [form.provider] : []}
                onValueChange={(v) => { if (v[0]) pickProvider(v[0] as CredentialProvider) }}
                variant="outline"
                spacing={2}
                className="grid w-full grid-cols-3"
              >
                <ToggleGroupItem value="gitlab" className="gap-2">
                  <GitlabIcon className="size-4" /> GitLab
                </ToggleGroupItem>
                <ToggleGroupItem value="github" className="gap-2">
                  <GithubIcon className="size-4" /> GitHub
                </ToggleGroupItem>
                <ToggleGroupItem value="custom" className="gap-2">
                  <Server className="size-4" /> Custom
                </ToggleGroupItem>
              </ToggleGroup>
            </FieldSet>

            {form.provider ? (
              <>
                {isCustom ? (
                  <>
                    <Field>
                      <FieldLabel htmlFor="cred-name">ชื่อ</FieldLabel>
                      <Input id="cred-name" required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="GitLab NHealth" />
                    </Field>
                    <Field>
                      <FieldLabel htmlFor="cred-base">Base URL</FieldLabel>
                      <Input id="cred-base" required value={form.baseUrl} onChange={(e) => setForm({ ...form, baseUrl: e.target.value })} placeholder="https://gitlab.nhealth-asia.com" />
                      <FieldDescription>workflow จะ match จาก host ของ repo URL</FieldDescription>
                    </Field>
                  </>
                ) : (
                  <p className="rounded-md border border-dashed p-3 text-xs text-muted-foreground">
                    ใช้ base URL ของ {BUILTIN[form.provider as 'gitlab' | 'github'].label}: <span className="font-mono">{BUILTIN[form.provider as 'gitlab' | 'github'].baseUrl}</span>
                  </p>
                )}

                <FieldSet>
                  <FieldLegend>วิธีเชื่อมต่อ</FieldLegend>
                  <ToggleGroup
                    value={[form.method]}
                    onValueChange={(v) => { if (v[0]) setForm({ ...form, method: v[0] as AuthMethod }) }}
                    variant="outline"
                    spacing={2}
                    className="grid w-full grid-cols-3 text-xs"
                  >
                    <ToggleGroupItem value="token">Token</ToggleGroupItem>
                    <ToggleGroupItem value="oauth">OAuth</ToggleGroupItem>
                    <ToggleGroupItem value="password">User / Pass</ToggleGroupItem>
                  </ToggleGroup>
                </FieldSet>

                {form.method === 'token' ? (
                  <Field>
                    <FieldLabel htmlFor="cred-token">Token</FieldLabel>
                    <Input
                      id="cred-token"
                      type="password"
                      required={tokenRequired}
                      value={form.token}
                      onChange={(e) => setForm({ ...form, token: e.target.value })}
                      placeholder="glpat-… / github_pat_…"
                    />
                    {editing?.hasToken ? <FieldDescription>เว้นว่างเพื่อใช้ token เดิม</FieldDescription> : null}
                  </Field>
                ) : null}

                {form.method === 'oauth' ? (
                  <>
                    <Field>
                      <FieldLabel htmlFor="cred-client-id">Client ID</FieldLabel>
                      <Input id="cred-client-id" required value={form.clientId} onChange={(e) => setForm({ ...form, clientId: e.target.value })} />
                    </Field>
                    <Field>
                      <FieldLabel htmlFor="cred-client-secret">Client secret</FieldLabel>
                      <Input
                        id="cred-client-secret"
                        type="password"
                        required={secretRequired}
                        value={form.clientSecret}
                        onChange={(e) => setForm({ ...form, clientSecret: e.target.value })}
                      />
                      {editing?.hasClientSecret ? <FieldDescription>เว้นว่างเพื่อใช้ secret เดิม</FieldDescription> : null}
                    </Field>
                  </>
                ) : null}

                {form.method === 'password' ? (
                  <>
                    <Field>
                      <FieldLabel htmlFor="cred-username">Username</FieldLabel>
                      <Input id="cred-username" required value={form.username} onChange={(e) => setForm({ ...form, username: e.target.value })} />
                    </Field>
                    <Field>
                      <FieldLabel htmlFor="cred-password">Password</FieldLabel>
                      <Input
                        id="cred-password"
                        type="password"
                        required={passwordRequired}
                        value={form.password}
                        onChange={(e) => setForm({ ...form, password: e.target.value })}
                      />
                      {editing?.hasToken ? <FieldDescription>เว้นว่างเพื่อใช้ password เดิม</FieldDescription> : null}
                    </Field>
                  </>
                ) : null}

                {isCustom ? (
                  <Field>
                    <FieldLabel htmlFor="cred-headers">Headers (JSON) <span className="font-normal text-muted-foreground">ไม่บังคับ</span></FieldLabel>
                    <Textarea id="cred-headers" rows={3} value={form.headers} onChange={(e) => setForm({ ...form, headers: e.target.value })} placeholder='{"X-Api-Key":"..."}' />
                  </Field>
                ) : null}
              </>
            ) : null}

            <DialogFooter>
              <Button type="button" variant="ghost" onClick={() => setOpen(false)}>ยกเลิก</Button>
              <Button type="submit" loading={saving} disabled={!form.provider}>{editing ? 'บันทึก' : 'เพิ่ม'}</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  )
}
