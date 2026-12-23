import { PKPass } from 'passkit-generator'
import { getPrisma } from './db'
import { entryLabelsForTickets, withEntryLabel } from './type-scan-window'
import { hostedByForEvent } from '@/lib/hosts/store'
import { loadSigningKeys, signTicketToken } from './qr'
import { SAMPLE_BANNER } from './config'

export type ApplePassOrder = {
  publicNumber: string
  email: string
  event: {
    id: string
    slug: string
    name: string
    agePolicy: string
    isSample: boolean
    startsAt: Date
    doorsAt: Date
    heroImageUrl: string | null
    venue: {
      name: string
      address: string
      city: string
      state: string
      postalCode: string
      timezone: string
    }
  }
  tickets: {
    id: string
    eventId: string
    ownerName: string
    tokenVersion: number
    status: string
    ticketType: { name: string }
  }[]
}

type ApplePassConfig = {
  passTypeId: string
  teamId: string
  signerCert: Buffer
  signerKey: Buffer
  wwdr: Buffer
}

// Icon PNGs embedded as base64 so this module has no filesystem dependency
const ICON_29 = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAB0AAAAdCAIAAADZ8fBYAAAACXBIWXMAAAsSAAALEgHS3X78AAAFP0lEQVRIx61WWWyVRRSe833n/MWKCgYlJkYxASNCfNGwGDYjGAQejLgkmmgkxg3loaCogUSjYhEJKqCoUR4QEdFKbNVAZHFBEbCyqAEkLMoiSy2UQim3vfXM3BalBeHBydyb/885880539n+ENKQEJCmhH+Gv7Jl8YRAC/lW89/HTz3OLHE25y8K0kekt0hXaQbUEHxlFHkXeJnIJSLXRwF0TgKdknwvaT7VK82+Ip0SXvwxoQwDGqhN4Ct0wNA+hJm0erJJpEmwlTrVbL8LUJ9lPDE+CusB2n6zBvI4mBc2qQ0DmzELlN0scFCHeDVtPOWIZENAveC4Q4ewk7pRrSnICtXzBUscN8T/1fFBqgVrwU3KgUAzZgF3uCCPqMI0uMKy1qWFe6m3g5PjM44J1mfZMZFq8BHq3qgEn6SuRMT9HZyrNpt2hbTw0IIrCZelYHvBb4hYKxInvYBawF8/cpUjM/iF2ihwC64F1yXJ+gBHP0heKafQN575BLxDsC09H6A+DM5ylBBZnkB9PfngqERl36UWB/k1WbOd9iZtllnXVvqOQOS3IUhjCO6rzWp1rlqCy0d+pYraTTAkieV9HRwKZkG2JB78pl1gNTmiFb8DAHf3YXAPuA+cqDqBdCprgIPgGuqQ5M/zRL6gHhF8RWsfpCjI19RDgj3QfQLnYaC0xMK5IiXk2+SL1B4ij1I/pk4nPaIdaxntc+prflNUll2COBULVUeCbux48APV0kTC+9T3qJPAfoni0FFknUZb6sC+4BPOLHhYeJXIADQHX6RCWMcIUY3oolXULiI/MgovtqLdyefuTOfwKHS4s9FBZDU0RjWwUm0azSH+grMpN4D1/gotp22Ifpc1avtVc1GYM6hLktMWabYj7VbQtkQ9pNRzp6OgMq7GnPG5M8YQa4TdggwCfMXjfx6tMj7ID2pVGpXwWQUP8Li7WO2PZNZmag14hBxc0Lcy5YxHlWdXLkhe4K5wXE+eHJgTNDgVQdyfT1OryEagmq41ctFwLDbHjYp7stRIVOV+x71AsCraLmVqSzxTPcg9YkQ9Eh23HvGy3eni7dSRdDUj1kw1zzEP+cbIr+2QVAPUlkbJsNR5iPqmGJyv2h885D70BBN2Dc5v9Fud4CWzcrOtzobqwbQ4CixJTnO4ZZb9GVlK1yQLPJVcX5lD3QBOTYWqhPqtq0BeLeib6ssCtW/UKjSbq9lnvkus11g32oXgmf0TOE1tPvg9+R24nDqFGmuph+E5IbRL00exyHOqFWqeGheK3EYcN/X6ci+4IivyCx5MCWJJuPDfXXAT4AW6KISsbT8oJN5Yt4h6a9K9p3hq6kKyN/ClZWPV1prdAx0s6BDCnWQf8DFyeZZtM3sjFamTulGhfRUK/KQU4UOTUgtSFX7LsgrLxlDXU8cw1sa82iDwQ9U5atWqE9W2qY5NlYGna0huzqe0jSlZc8Am1WfUOgump+pxH1lLLgLHUddYkcfvz7Q5lpWAY1QvPlHM2kIXVq8T7CJz1H5J8Z7AEeo71NlZUT5eac9HrNiWvF31EEwxKzX7rzZ6eZAewEOxzmJGpCxe9HjsbCzPsnE0byLLLRsGvdEDTvWAVzu1F9Sytl288FIcgm+XWVZmVhtj0/sFJ4O3AO6xZWp3C931L9M8m8epFbrtA4JrTmd+gezR1EqLRpVTa6mj3WOI1dq7rPchz1TX9Kg3C2dDtfhkrFN/bBQizKPHLVods0D7S/OXTYcg/uzFc7aXWk8BxJbBNh9EZxiXBukukrWckf/3U0jO9B12NuNvcfGNBCv4PKsAAAAASUVORK5CYII=',
  'base64',
)
const ICON_58 = Buffer.from(
  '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',
  'base64',
)

const LOGO_29 = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAB0AAAAdCAYAAABWk2cPAAAACXBIWXMAAAPoAAAD6AG1e1JrAAAFCElEQVRIie2VX0jbVxTH70lm89JZ0znKOmXYRogvQ/bQaoswJMxILbSSpDYkiAkVNA3WCSqVlMZ1lYJopw3DdMkcaWvAZJrEOa2k7YOFFGftJpbVorUaUVPnNCGNf5LLOBd/YsFppU9jvXC4597c/D6/c873nh8h78f/YQAAnAWAIgBQEUL4uBcXFycVi8XfHDhwoAIAMgBAvW5fEEKE6+c166bdZIWEEMFOxIRbt27RlZUV2tnZSQEgRSKRdL58+ZLGYjEaXYvS1tZWOjIyws7o9frfhUJhxevXr9lvU1NTbObs/v37lBCStiO07U4bA3g8Hnrw4MHvFhcX2bq3t5cGAgHmP3v2jM0PHjygarV6DP2xsTHK/RfPXr16lRYXF0cIIUm7ghYVFbEHPnr0iPL5/C+1Wu0grgcGBujS0hJdXV1lANwzGAwLt2/fZv7y8jLF6Kurq1+8TUHfgMpkMj/6jx8/pjweL+fcuXNDuPZ6vdRisayhj4apTk5ObsLS4Lq/v5+azWaal5fnX9fF20HD4TB9/vw5nZubY+t79+7R+fl55l+4cGH0yJEjP3FQt9sdBYB0Dvrq1Ss6Pj7OdEEI+Xw75n4ej5duMpno5OTkhkkkkvDo6OiGkKxW68qePXuyeTyetKenh505efLkXQAQNzc3UxQdZy6XC8X479BTp075MG2Y1vj4+B81Gs3fuK6oqFjVaDQBFM/g4CCr4aVLl6byT+dP9/X1UbvdTgUCQZnBYIji+crKSpZ+r9fLztbU1Pj5fH7mllCdTsdEgtbQ0DBvNBpD6Le0tESNRuMMlzYUEPo+n4/NaFVVVTNcWaxWK5tnZmYop3y5XH53Ryh3Tzno5cuXp9G32WxrNpttGX2sGXc+GAyyO7kZ6vP56NOnT5kvkUgc20JnZ2c3HsZBDQbD5Oa9iYkJajQamXq5u8sZBw0GgzQSibBoMzMz27eFOp1O2tHREdsMvXjx4gT6w8PDG83h/PnzEfRv3rz5Rqo5aEdHR8zhcLAXu3HjRgQAtocmJye3cPUwm83R6urqcfTr6uqYOFCVXFcym82xo0eP3sFGsRka21QqqVT665aRikSibxUKRdfx48d/BoD92dnZwwjo7u7GHhuura2NIUgmkwXwxXBfp9O9yMjIcADApzk5OV1KpdKXlZUVVSqVgYKCgl6FQtGdmppaRwhJIDsNABBardag0+kMCQQCpUgk+mVhYYHmn87/y+l0BlUqVczlcsWysrL+SE1NrTpx4oT78OHDrSaTaQ5bptvtXgOA7XvuFtDP+vr6Yl6vdzkhIaHc4/FEUK0Y+ZkzZyIopNLS0jW8FiUlJeGuri7a3t7OFO9wOPBuhgHgE7LbcejQoSqLxRJC8WC9ysvLnwiFwuL6+vrZoaEh1luxXmq1mmKTwPq13WlblcvlUyiuffv2le4KyOPxMpKSksoTExOv4LfTYrEsAMDHe/fuLQyFQqyeNpuNNYumpiaam5sbQOj169f9mB29Xj8CAB++NTAlJeVr/KpgO/T7/SwCu90ekslkTpFI5MYUKhSK6bS0tIeYUoxaLBa36fX63xobG/3Hjh37HgA+2lWUlZWVT+x2+3JZWdmfePFVKtXD+vp6P9YPXwCvEjZzjBh9rVY7gGon7zISExMLGhoapq9duzYuEolqAOADND6f/1V6evoVuVxuLywsdEml0h/i4+PPEkLi3gn4fvznxz/TIXKv9TEkyQAAAABJRU5ErkJggg==',
  'base64',
)
const LOGO_58 = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAADoAAAA6CAYAAADhu0ooAAAACXBIWXMAAAPoAAAD6AG1e1JrAAAMDklEQVRoge1aCVBV1xl+5z859773ymMpCAygryBawEwY4A0aqSIWaUldCAOYCkLVaGJiIiZm3MZorUsy1iQmJpmIWo1ajUs0mhg141o3GpfUta51I4lLieKIstw7ne/2XXrvA8Ij+tJ2hn/mn8c9595zz3f+/b9YLG3URm3URm3URm3URr4ixlhL80IIEcwYs1r+j+gRxthSItptZMbYxxaLxaHfxBh7hIiGBAQE7Ordu3d1fn5+fVZWVm1ISMghIhpNRC8zxrZ68DoiCnc/n8UYw9p73LzX8LvP/WtkjO1hjG22WCyRD4ySMdahX79+yt27d1Wdq6ur1eHDhyuMsW76PSEhIQfmzZun3rlzR1UUpYHv3bunlpWVKSEhIcrp06e1a51Xr16tcs4nYg1JkrZdvXpVrampaeDbt2+brsG1tbWm66lTp2IfTz4MoD/LyckxbR48cuRIFUCJKDQ6Ovr8mTNnGt2jM+irr75SZ82aZRrHgQUHBx8konbp6em1ns+t+POKZtfUefr06T8OUFmW13z55Zctbgi8adMmTSOMB1BUVKQIIaa99dZbpntv3Lih5ufnews016dAhRDDBg0apHjOlZWVqQMGDFA++eQT0zjUbvv27aaxNWvWqER0/8KFC6ZxAO/Xr59p7NSpU2pQUJAaGBios2K1WisYY06fApVl+WPYmXF827Zt2PhKWZbb22y2gxcvXjTNL1myxHQNO+zatWuj9RMTExVPoDioysrKBq6oqMC7drYUBbwixlh0Tk6OSWogt0QPlZeXmzbz0ksvKUT0CzxLRC8uXrzY9Nybb76pHjlyxPTMp59+arret28fnNR2T6CeDBvnnCMCeAemtRJ1A1VkWd61Y8cO09y4ceMAtI8baOmHH37YCOjo0aMbrWe8Hjp0KA5xkJdAd/kMqOJWXSI6+tprr5nG9+/fj01u4px3dDgcRxAyjPPPP/+8GhIScsczDOn83Xffqf7+/sfdYc00Bzvu1q2bpupgl8uFPRxjjPn7DCjCya5du9SNGzdqtmOUzvLly9WCggJly5YtjWwsJibmuiRJkxYuXNgk0Pfff1/hnL9ssVjaewLF4UCDdN65c6c6ZswYeN3Ch2WjzapPfV29un79+u9VMaMjIqI/EFGIy+Wqbuqe1NTUe5gH0L59+7a45rvvvoswV/ywgDYKIUZOSEjQTripOd3+jh49iuQAKvkTrEtES6DmRvs8dOgQ1H6l+9VeAUU29iBAbYyxDCL6pRCiKD09XcGmmuOIiIhqu91+eerUqVqgbyIFBMhrnPM49/p2IcQreXl5yoEDB7Q18Dt48GA4l0zGWAJj7LdpaWnq3r17G3jPnj0m3r17t1paWgrVLfpBKIlo9rPPPqtMnjxZ1fmpp56C2p0iormc85vGOXBUVNQtSZJO4++PPvpIkzDsF85q0qRJ8LRK9+7d7xJRmRBi/tNPP61MnDhR1TkjIwMglxFRcHx8fA3WefXVVzXOzMxUBw4caHqfzqWlperjjz9ezTlfxBj7aWuBlh07dswkGSTQycnJd4go2mazHWvCtupsNtuJ5lRMpy+++ELLaA4fPmyav3btmhoaGnoOUs99MtdkKq+//rq6YcOGFtNLh8NxkDEmtQro8ePHGy0G9ZIk6TObzXbcc87lctXZ7fa/GT1wczx//nz14MGDjQ5i0aJFsNFlnj7BG6CKoqgzZ86E1g1uDdAFTQEFvfDCC4okSbXwtp4SFUIchuSN459//nmjTOjWrVuqZ0ale3D4g/79+5ucVFNAly1bptm2cay8vByOae4DS1TfZHR0tCl26hK12WyH4HyM47GxsVV+fn4VxnEAghdurpwDUOMYgMLejfcmJSVpGZR+ILpZENHMB5aozuvWrVPv379v2owb6F+RlhnvhbNA2mccQzKOfLa59VH1gIxAPSWqv0e/r76uHtVOHRGlPDSgTTFU12q1lhvrzeZ4/PjxWrjwdm1vbPTAgQNqWFjYdSJq/0BAETK+70Uul6uWc763qqqqRYchhLjjKVHP2rUloIgKnnn0/n/n2SseCGhRUZGmsi0A3Q0bNo7fvHnTdD1u3Dh47otGoKCePXuqZ8+e9RpocnJyTWho6G1PpxgfH19JROwHOSNQcXGx0r59+/ueQAyqWytJ0i4UxMbxESNGmK4hcTgzT6AulwuFdr23QGH3KB6MY6BHH3301g8GCi4pKUHmMn3UqFGNNgJyA93uKcHg4GCtwoDKvv322wo6CtAMT6Cpqan1yJiaUmFv4+i5c+e0ON8a1W0SKGPsMSHEZ57xSwfKOd92/fp1bQzhB+CQAqLGxBjaKggJ+BuAPTSijnMeGhsbe8PToXkDtLKyUk1LS6smIpfXQBlj82bPnq21G3Xu2bMnkuefE1FMYmLiHbQ/Vq1aBTAKwCA3jo+Pr0N2g4YXCmw9UcBYQUGB9jc0Ao0vFACQLFI3cKdOnaoZY0REz6Cox5zOxcXFWj68du3aRoy9TZgwAYXFecZYb69BuoFGMMaekSRppCzLz0mS9Jyxpcg5/11MTIyydetWLVVDNgSV/fbbb9EwuxAeHl4DxwJC5SLL8vq8vLw63Jv7ZK52AIjDmZmZyLKmS5L0CmMs+z8KRSVCiLGc87GSJKGbXxMeHq7YbDYU5Ws556+AiWgsYwx764kvCq0C6cUh8IiIiMNXrlzRgMAhtGvXbr8QYqEkSavsdvsZdB4A6sSJE0jgyyMjI49AbZGiweno6g7nI4TI5ZxnIxlHsA8PD99ht9v/iOLb4XCsnTBhgnLp0iVtPTjCjIyMKiKKsviaiKjXtGnTtM3CtYeFhR2FCDAnSVLuxIkTGxLyXr16KR07dryNmAfbTUhIULKzs5UpU6ao2dnZNWFhYcqcOXOUN954A5Ka63Q6/w4whYWFeO4y0kQQOolQURAKAiLK9zlQxlihsTfbpUuXq5zzICGEX1xc3BXdkSDBgF0CICSCPi2cCgjXkiTdXrp0aYNjkmX5MqQHlU5OTlb0mLpy5Uo0rZXz589r14WFhUjzYn0OlIg65uXl1WLDeDHqyuTk5Aqr1foXo2c8efJkw0YjIiKuomsHTwyaMWMGqhRNI3APpEVE1VDt9957T9VbpDikxMTEhioFbRPO+QW3TfqeOOe/h9fE6euAjeECCTc8clpa2k109GRZXoH6E4S0LSwsrOEgQNnZ2WqfPn0UHISxKIAUocr4RWbm7++vfQlISEj45qH0cr0hznmx0+k8VlJSoowZM6YhVqIlGRMTc5FzPpwx5sc5f6ykpKQh4xkyZIiW1ei9JXhrfEfBd5WhQ4cqH3zwgTF+Kr179/6nzWb7ODAw8OLmzZu154KCgnZbfgxijDWw1WrNRzGubw5JAufcGIoW6NJDrYkvZLBRxFqMYfOIs6tXr8ZXtdPG4qGgoKDG4XAsgGlAraHq+fn594ko1afgiOgXsiwvS0xMPJOenn4jPj7+RGRk5Nd62oeQExgYuMOoVgkJCf/QN47OHSTSvXt3BR08PYOCWiclJSkBAQHHkSzo92NOr1BgJsOGDavnnA/xKUghxLTS0tJ6NLF029I3oG8MjiQ4OPgo53wyEfVgjNmcTudJvb0C9c7KyqqSJGkusilICJJFmxNzyK7sdvuWBQsWaHMgPAsnl5SUVEFEv7H4kjjnT4wfP17RpYZYOXDgQMXzswIIwFFUz5o1SxkwYMC9Dh06VKE1gpan0+lEWFkhSdKcgICAewg/ehKPVktcXNwlIpI55y9GRUXtT0lJORccHLyFiEYRUcP/S/iMJElaDlcPVercufM3NpttWpcuXa7oGQuqBjgk/DaVcMMjo0iAuuIQ8N3G2ETD4QwaNKiGc/4r/Z26D/jRiDFmkWX5T5cvX9Y2hazonXfe0epKEOKo0+k8IUlSH1mWF+fk5FQj2W7ua1lTLZBu3bqhBfKE5b9NRJTSt2/far2oBkHCU6ZMUfz8/NYQUaDh3iDO+QiHw7EBoWHs2LEK0jZ08RAD4WWREOA7akpKCsLQjFZ32H1JjLGuAQEBG3v06PG1y+U6a7Val3DOe33fM5xzLoToRES/FkIUCyGeEUIM5Zz3F0J09roT0EZt1EZt1EZtZPmfo38B3rDK8JCVBUQAAAAASUVORK5CYII=',
  'base64',
)

function applePassConfig(): ApplePassConfig | null {
  const passTypeId = process.env.APPLE_PASS_TYPE_ID?.trim()
  const teamId = process.env.APPLE_TEAM_ID?.trim()
  const certB64 = process.env.APPLE_PASS_CERT_BASE64?.trim()
  const keyB64 = process.env.APPLE_PASS_KEY_BASE64?.trim()
  const wwdrB64 = process.env.APPLE_WWDR_CERT_BASE64?.trim()
  if (!passTypeId || !teamId || !certB64 || !keyB64 || !wwdrB64) {
    if (passTypeId || teamId || certB64 || keyB64 || wwdrB64) {
      console.error(JSON.stringify({
        level: 'error',
        msg: 'apple_pass_incomplete',
        detail: 'Set APPLE_PASS_TYPE_ID, APPLE_TEAM_ID, APPLE_PASS_CERT_BASE64, APPLE_PASS_KEY_BASE64, and APPLE_WWDR_CERT_BASE64 together.',
      }))
    }
    return null
  }
  return {
    passTypeId,
    teamId,
    signerCert: Buffer.from(certB64, 'base64'),
    signerKey: Buffer.from(keyB64, 'base64'),
    wwdr: Buffer.from(wwdrB64, 'base64'),
  }
}

export function applePassConfigured(): boolean {
  return applePassConfig() !== null
}

type ApplePassHealthReport = {
  configured: boolean
  envVars: Record<string, 'set' | 'missing'>
  certParsed?: boolean
  keyParsed?: boolean
  wwdrParsed?: boolean
  error?: string
}

export function applePassHealth(): ApplePassHealthReport {
  const envVars: Record<string, 'set' | 'missing'> = {
    APPLE_PASS_TYPE_ID: process.env.APPLE_PASS_TYPE_ID ? 'set' : 'missing',
    APPLE_TEAM_ID: process.env.APPLE_TEAM_ID ? 'set' : 'missing',
    APPLE_PASS_CERT_BASE64: process.env.APPLE_PASS_CERT_BASE64 ? 'set' : 'missing',
    APPLE_PASS_KEY_BASE64: process.env.APPLE_PASS_KEY_BASE64 ? 'set' : 'missing',
    APPLE_WWDR_CERT_BASE64: process.env.APPLE_WWDR_CERT_BASE64 ? 'set' : 'missing',
  }
  const config = applePassConfig()
  if (!config) {
    return { configured: false, envVars }
  }
  // Try parsing each cert/key to surface format errors
  const report: ApplePassHealthReport = { configured: true, envVars }
  try {
    // eslint-disable-next-line
    const forge = require('node-forge') as any // node-forge has no bundled types
    try {
      forge.pki.certificateFromPem(config.signerCert.toString('utf-8'))
      report.certParsed = true
    } catch {
      report.certParsed = false
      report.error = 'APPLE_PASS_CERT_BASE64 is not a valid PEM certificate'
    }
    if (report.certParsed !== false) {
      try {
        const key = forge.pki.decryptRsaPrivateKey(config.signerKey.toString('utf-8'), undefined as unknown as string)
        report.keyParsed = key !== null
        if (!report.keyParsed) report.error = 'APPLE_PASS_KEY_BASE64 decoded to null — check key format'
      } catch (e) {
        report.keyParsed = false
        report.error = `APPLE_PASS_KEY_BASE64 parse error: ${e instanceof Error ? e.message : String(e)}`
      }
    }
    if (report.certParsed !== false && report.keyParsed !== false) {
      try {
        forge.pki.certificateFromPem(config.wwdr.toString('utf-8'))
        report.wwdrParsed = true
      } catch {
        report.wwdrParsed = false
        report.error = 'APPLE_WWDR_CERT_BASE64 is not a valid PEM certificate'
      }
    }
  } catch (e) {
    report.error = `Health check failed: ${e instanceof Error ? e.message : String(e)}`
  }
  return report
}

function formatPassDate(date: Date, timeZone: string): string {
  return new Intl.DateTimeFormat('en-US', {
    timeZone,
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  }).format(date)
}

function formatPassTime(date: Date, timeZone: string): string {
  return new Intl.DateTimeFormat('en-US', {
    timeZone,
    hour: 'numeric',
    minute: '2-digit',
  }).format(date)
}

export async function generateApplePass(
  ticket: ApplePassOrder['tickets'][number],
  order: ApplePassOrder,
  token: string,
): Promise<Buffer | null> {
  const config = applePassConfig()
  if (!config) return null

  const tz = order.event.venue.timezone
  const dateLabel = formatPassDate(order.event.startsAt, tz)
  const timeLabel = formatPassTime(order.event.startsAt, tz)
  const doorsLabel = formatPassTime(order.event.doorsAt, tz)
  const venue = order.event.venue
  const entry = (await entryLabelsForTickets(getPrisma(), [ticket.id], tz)).get(ticket.id)
  const hostedBy = await hostedByForEvent(order.event.id, (order.event as { brand?: string }).brand).catch(() => null)

  const passJson = {
    formatVersion: 1,
    passTypeIdentifier: config.passTypeId,
    serialNumber: ticket.id,
    teamIdentifier: config.teamId,
    organizationName: 'LoveNRnB',
    description: order.event.name,
    logoText: 'LoveNRnB',
    foregroundColor: 'rgb(255, 255, 255)',
    backgroundColor: 'rgb(204, 0, 0)',
    labelColor: 'rgb(240, 237, 232)',
    ...(order.event.isSample ? { userInfo: { sample: true, banner: SAMPLE_BANNER } } : {}),
    eventTicket: {
      headerFields: [
        { key: 'order', label: 'ORDER', value: order.publicNumber },
      ],
      primaryFields: [
        { key: 'event', label: 'EVENT', value: order.event.name },
      ],
      secondaryFields: [
        { key: 'date', label: 'DATE', value: dateLabel },
        { key: 'time', label: 'SHOW', value: timeLabel },
        ...(hostedBy ? [{ key: 'host', label: 'HOSTED BY', value: hostedBy.replace(/^Hosted by /, '') }] : []),
      ],
      auxiliaryFields: [
        { key: 'doors', label: 'DOORS', value: doorsLabel },
        { key: 'venue', label: 'VENUE', value: venue.name },
        { key: 'type', label: 'TICKET', value: withEntryLabel(ticket.ticketType.name, entry) },
      ],
      backFields: [
        ...(hostedBy ? [{ key: 'hostedBy', label: 'Hosted By', value: `${hostedBy.replace(/^Hosted by /, '')}. Tickets powered by LoveNRnB.` }] : []),
        ...(entry ? [{ key: 'entry', label: 'Entry Window', value: `${entry}. You must arrive and have your ticket scanned by then. Admission is not guaranteed after the cutoff; a new ticket may be required.` }] : []),
        { key: 'holder', label: 'Ticket Holder', value: ticket.ownerName },
        { key: 'age', label: 'Age Policy', value: order.event.agePolicy },
        { key: 'address', label: 'Address', value: `${venue.address}, ${venue.city}, ${venue.state} ${venue.postalCode}` },
        {
          key: 'admission',
          label: 'Admission',
          value: 'Show this pass at the door. Screenshots are not accepted. This QR code is unique to your ticket — do not share it.',
        },
      ],
    },
    barcodes: [
      {
        format: 'PKBarcodeFormatQR',
        message: token,
        messageEncoding: 'iso-8859-1',
        altText: order.publicNumber,
      },
    ],
    // Keep legacy barcode for older iOS
    barcode: {
      format: 'PKBarcodeFormatQR',
      message: token,
      messageEncoding: 'iso-8859-1',
      altText: order.publicNumber,
    },
  }

  try {
    const pass = new PKPass(
      {
        'pass.json': Buffer.from(JSON.stringify(passJson)),
        'icon.png': ICON_29,
        'icon@2x.png': ICON_58,
        'logo.png': LOGO_29,
        'logo@2x.png': LOGO_58,
      },
      {
        signerCert: config.signerCert,
        signerKey: config.signerKey,
        wwdr: config.wwdr,
        signerKeyPassphrase: undefined as unknown as string,
      },
    )

    const buffer = await pass.getAsBuffer()

    // Store serial number for de-dup tracking
    await getPrisma().ticket.update({
      where: { id: ticket.id },
      data: { applePassSerial: ticket.id },
    })

    return Buffer.from(buffer)
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Apple Pass generation failed'
    console.error(JSON.stringify({
      level: 'error',
      msg: 'apple_pass_failed',
      ticketId: ticket.id,
      order: order.publicNumber,
      error: message.slice(0, 300),
    }))
    return null
  }
}

/** Build the Apple Pass token for a given ticket. Returns null if signing keys unavailable. */
export function buildApplePassToken(ticket: {
  id: string
  eventId: string
  tokenVersion: number
  status: string
}): string | null {
  if (ticket.status !== 'issued') return null
  try {
    const keys = loadSigningKeys()
    return signTicketToken({
      tid: ticket.id,
      eid: ticket.eventId,
      v: ticket.tokenVersion,
      kid: keys.kid,
    }, keys)
  } catch {
    return null
  }
}
