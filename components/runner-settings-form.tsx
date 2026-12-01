'use client'

import { useEffect, useState } from 'react'
import { Box, Save } from 'lucide-react'
import { toast } from 'sonner'
import { Badge } from '@/components/ui/confluence/badge'
import { Button } from '@/components/ui/confluence/button'
import { Card, CardContent, CardHeader } from '@/components/ui/confluence/card'
import { Field, FieldDescription, FieldGroup, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { api } from '@/lib/api-client'
import type { RunnerResponse } from '@/lib/types'

export function RunnerSettingsForm() {
  const [data, setData] = useState<RunnerResponse | null>(null)
  const [dockerHost, setDockerHost] = useState('')
  const [dockerBin, setDockerBin] = useState('')
  const [maxConcurrentScans, setMaxConcurrentScans] = useState(2)
  const [saving, setSaving] = useState(false)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    api.runner()
      .then((res) => {
        setData(res)
        setDockerHost(res.settings.dockerHost)
        setDockerBin(res.settings.dockerBin)
        setMaxConcurrentScans(res.settings.maxConcurrentScans)
      })
      .catch((e: any) => toast.error(e?.message || 'โหลด runner settings ไม่สำเร็จ'))
      .finally(() => setLoading(false))
  }, [])

  async function save(event: React.FormEvent) {
    event.preventDefault()
    setSaving(true)
    try {
      const res = await api.saveRunner({ dockerHost, dockerBin, maxConcurrentScans })
      setData(res)
      toast.success('บันทึก runner settings แล้ว')
    } catch (e: any) {
      toast.error(e?.message || 'บันทึกไม่สำเร็จ')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-1">
        <h1 className="text-2xl font-semibold tracking-tight">Runner</h1>
        <p className="text-sm text-muted-foreground">
          ตั้งค่า Docker host ที่ใช้ build/save image และจำนวน scan ที่รันพร้อมกัน
        </p>
      </div>

      <Card>
        <CardHeader
          title="Docker engine"
          description={data?.docker.host}
          icon={<Box />}
          action={
            <Badge tone={data?.docker.ok ? 'success' : 'danger'} dot>
              {data?.docker.ok ? `พร้อม${data.docker.version ? ` · ${data.docker.version}` : ''}` : 'ไม่พร้อม'}
            </Badge>
          }
        />
        <CardContent>
          <form onSubmit={save} className="flex flex-col gap-4">
            <FieldGroup>
              <Field>
                <FieldLabel htmlFor="docker-host">Docker host</FieldLabel>
                <Input
                  id="docker-host"
                  required
                  value={dockerHost}
                  onChange={(e) => setDockerHost(e.target.value)}
                  placeholder="unix:///var/run/docker.sock หรือ ssh://root@host"
                />
                <FieldDescription>รองรับ unix://, ssh:// และ tcp://</FieldDescription>
              </Field>
              <Field>
                <FieldLabel htmlFor="docker-bin">Docker binary</FieldLabel>
                <Input id="docker-bin" required value={dockerBin} onChange={(e) => setDockerBin(e.target.value)} placeholder="docker" />
              </Field>
              <Field>
                <FieldLabel htmlFor="max-scans">Max concurrent scans</FieldLabel>
                <Input
                  id="max-scans"
                  type="number"
                  min={1}
                  max={20}
                  required
                  value={maxConcurrentScans}
                  onChange={(e) => setMaxConcurrentScans(Number(e.target.value))}
                />
              </Field>
            </FieldGroup>
            {data?.docker.error ? (
              <p className="text-xs text-destructive">{data.docker.error}</p>
            ) : null}
            <div className="flex flex-wrap items-center gap-3">
              <Button type="submit" icon={<Save />} loading={saving} disabled={loading}>บันทึก</Button>
              <span className="text-xs text-muted-foreground">
                ค่าเริ่มต้นจาก env: {data?.defaults.dockerHost} · {data?.defaults.maxConcurrentScans} scans
              </span>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  )
}
