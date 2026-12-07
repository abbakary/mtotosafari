import type {
  IntegrationStatus,
  NotificationChannel,
  NotificationEventType,
  NotificationStatus,
} from '../types'

export interface DispatchPayload {
  channel: NotificationChannel
  to: string
  subject?: string
  message: string
  eventType: NotificationEventType
  metadata?: Record<string, string | undefined>
}

export interface DispatchResult {
  provider: string
  status: NotificationStatus
  providerMessageId?: string
  error?: string
}

function isAllowedProviderUrl(raw: string | undefined): string | null {
  if (!raw?.trim()) return null
  try {
    const parsed = new URL(raw.trim())
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null
    const host = parsed.hostname.toLowerCase()
    if (
      host === '169.254.169.254' ||
      host === 'metadata.google.internal' ||
      host.endsWith('.internal')
    ) {
      return null
    }
    return parsed.toString()
  } catch {
    return null
  }
}

export function getIntegrationStatus(): IntegrationStatus {
  const smsProvider = (process.env.SMS_PROVIDER || 'sandbox').trim().toLowerCase()
  const emailProvider = (process.env.EMAIL_PROVIDER || 'sandbox').trim().toLowerCase()
  const smsConfigured = Boolean(
    smsProvider !== 'sandbox' &&
      process.env.SMS_API_KEY?.trim() &&
      (smsProvider === 'twilio' || smsProvider === 'africastalking'
        ? isAllowedProviderUrl(process.env.SMS_API_URL) || smsProvider === 'africastalking'
        : isAllowedProviderUrl(process.env.SMS_API_URL)),
  )
  const emailConfigured = Boolean(
    emailProvider !== 'sandbox' &&
      process.env.EMAIL_API_KEY?.trim() &&
      (emailProvider === 'resend' || emailProvider === 'sendgrid'
        ? true
        : isAllowedProviderUrl(process.env.EMAIL_API_URL)),
  )

  return {
    smsProvider,
    smsConfigured,
    emailProvider,
    emailConfigured,
    parentPortalPath: '/parent',
  }
}

export function getParentPortalUrl(): string {
  const base = process.env.APP_BASE_URL?.trim().replace(/\/+$/, '')
  return base ? `${base}/parent` : '/parent'
}

export async function dispatchSms(payload: DispatchPayload): Promise<DispatchResult> {
  const provider = (process.env.SMS_PROVIDER || 'sandbox').trim().toLowerCase()
  const apiKey = process.env.SMS_API_KEY?.trim() || ''
  const senderId = process.env.SMS_SENDER_ID?.trim() || 'GoDrop'
  const endpoint = isAllowedProviderUrl(process.env.SMS_API_URL)

  if (!payload.to.trim()) {
    return { provider, status: 'Failed', error: 'Recipient phone number is empty.' }
  }

  if (provider === 'sandbox' || !apiKey) {
    return {
      provider: 'sandbox',
      status: 'Queued (Sandbox)',
      providerMessageId: `sbx_sms_${Date.now().toString(36)}`,
    }
  }

  try {
    if (provider === 'africastalking') {
      const targetUrl =
        endpoint || 'https://api.africastalking.com/version1/messaging'
      const username = process.env.SMS_USERNAME?.trim() || senderId
      const form = new URLSearchParams({
        username,
        to: payload.to.trim(),
        message: payload.message,
        from: senderId,
      })
      const res = await fetch(targetUrl, {
        method: 'POST',
        headers: {
          Accept: 'application/json',
          'Content-Type': 'application/x-www-form-urlencoded',
          apiKey,
        },
        body: form.toString(),
      })
      if (!res.ok) {
        return {
          provider,
          status: 'Failed',
          error: `SMS provider returned HTTP ${res.status}`,
        }
      }
      return {
        provider,
        status: 'Sent',
        providerMessageId: `at_${Date.now().toString(36)}`,
      }
    }

    if (provider === 'twilio' && endpoint) {
      const form = new URLSearchParams({
        To: payload.to.trim(),
        From: senderId,
        Body: payload.message,
      })
      const headers: Record<string, string> = {
        'Content-Type': 'application/x-www-form-urlencoded',
        Authorization: apiKey.includes(':')
          ? `Basic ${Buffer.from(apiKey).toString('base64')}`
          : `Bearer ${apiKey}`,
      }
      const res = await fetch(endpoint, {
        method: 'POST',
        headers,
        body: form.toString(),
      })
      if (!res.ok) {
        return {
          provider,
          status: 'Failed',
          error: `Twilio returned HTTP ${res.status}`,
        }
      }
      const data = (await res.json().catch(() => ({}))) as { sid?: string }
      return {
        provider,
        status: 'Sent',
        providerMessageId: data.sid || `tw_${Date.now().toString(36)}`,
      }
    }

    if (endpoint) {
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify({
          channel: 'SMS',
          from: senderId,
          to: payload.to.trim(),
          message: payload.message,
          eventType: payload.eventType,
          metadata: payload.metadata,
        }),
      })
      if (!res.ok) {
        return {
          provider,
          status: 'Failed',
          error: `SMS webhook returned HTTP ${res.status}`,
        }
      }
      return {
        provider,
        status: 'Sent',
        providerMessageId: `wh_sms_${Date.now().toString(36)}`,
      }
    }

    return {
      provider: 'sandbox',
      status: 'Queued (Sandbox)',
      providerMessageId: `sbx_sms_${Date.now().toString(36)}`,
    }
  } catch (err) {
    return {
      provider,
      status: 'Failed',
      error: err instanceof Error ? err.message : 'SMS dispatch error',
    }
  }
}

export async function dispatchEmail(payload: DispatchPayload): Promise<DispatchResult> {
  const provider = (process.env.EMAIL_PROVIDER || 'sandbox').trim().toLowerCase()
  const apiKey = process.env.EMAIL_API_KEY?.trim() || ''
  const fromAddress =
    process.env.EMAIL_FROM_ADDRESS?.trim() || 'Go Drop Transport <noreply@godrop.local>'
  const endpoint = isAllowedProviderUrl(process.env.EMAIL_API_URL)
  const recipient = payload.to.trim()

  if (!recipient || !recipient.includes('@')) {
    return { provider, status: 'Failed', error: 'Valid recipient email address is required.' }
  }

  if (provider === 'sandbox' || !apiKey) {
    return {
      provider: 'sandbox',
      status: 'Queued (Sandbox)',
      providerMessageId: `sbx_mail_${Date.now().toString(36)}`,
    }
  }

  const subject = payload.subject || 'Go Drop Transport Update'

  try {
    if (provider === 'resend') {
      const targetUrl = endpoint || 'https://api.resend.com/emails'
      const res = await fetch(targetUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify({
          from: fromAddress,
          to: [recipient],
          subject,
          text: payload.message,
        }),
      })
      if (!res.ok) {
        return {
          provider,
          status: 'Failed',
          error: `Resend returned HTTP ${res.status}`,
        }
      }
      const data = (await res.json().catch(() => ({}))) as { id?: string }
      return {
        provider,
        status: 'Sent',
        providerMessageId: data.id || `rs_${Date.now().toString(36)}`,
      }
    }

    if (provider === 'sendgrid') {
      const targetUrl = endpoint || 'https://api.sendgrid.com/v3/mail/send'
      const res = await fetch(targetUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify({
          personalizations: [{ to: [{ email: recipient }] }],
          from: { email: fromAddress },
          subject,
          content: [{ type: 'text/plain', value: payload.message }],
        }),
      })
      if (!res.ok) {
        return {
          provider,
          status: 'Failed',
          error: `SendGrid returned HTTP ${res.status}`,
        }
      }
      return {
        provider,
        status: 'Sent',
        providerMessageId: `sg_${Date.now().toString(36)}`,
      }
    }

    if (endpoint) {
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify({
          channel: 'EMAIL',
          from: fromAddress,
          to: recipient,
          subject,
          text: payload.message,
          eventType: payload.eventType,
          metadata: payload.metadata,
        }),
      })
      if (!res.ok) {
        return {
          provider,
          status: 'Failed',
          error: `Email webhook returned HTTP ${res.status}`,
        }
      }
      return {
        provider,
        status: 'Sent',
        providerMessageId: `wh_mail_${Date.now().toString(36)}`,
      }
    }

    return {
      provider: 'sandbox',
      status: 'Queued (Sandbox)',
      providerMessageId: `sbx_mail_${Date.now().toString(36)}`,
    }
  } catch (err) {
    return {
      provider,
      status: 'Failed',
      error: err instanceof Error ? err.message : 'Email dispatch error',
    }
  }
}
