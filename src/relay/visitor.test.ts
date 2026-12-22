import { describe, expect, it } from 'vitest'
import { visitorOf } from './visitor'

const visitor = (address?: string) =>
  visitorOf(new Headers(address === undefined ? {} : { 'CF-Connecting-IP': address }))

describe('who a visitor is', () => {
  it('is the address Cloudflare names', () => {
    expect(visitor('203.0.113.7')).toBe('203.0.113.7')
    expect(visitor('203.0.113.8')).not.toBe(visitor('203.0.113.7'))
  })

  it('takes an IPv6 address by its first 64 bits, however it is written', () => {
    const one = visitor('2001:db8:1:2::1')

    for (const same of [
      '2001:0DB8:0001:0002:ffff:ffff:ffff:ffff',
      '2001:db8:1:2:a:b:c:d',
      '2001:db8:1:2::',
      '2001:db8:1:2::192.0.2.1',
    ]) {
      expect(visitor(same)).toBe(one)
    }
    expect(visitor('2001:db8:1:3::1')).not.toBe(one)
    expect(visitor('2001:db8::1:2:0:0:1')).not.toBe(one)
  })

  it('expands the zeros that "::" leaves out, wherever they are', () => {
    expect(visitor('2001:db8::5:6:7:8')).toBe(visitor('2001:db8:0:0:1::'))
    expect(visitor('::1')).toBe(visitor('0:0:0:0:9:9:9:9'))
    expect(visitor('fe80::1%eth0')).toBe(visitor('fe80::2'))
  })

  it('keeps IPv4 addresses written as IPv6 apart', () => {
    expect(visitor('::ffff:203.0.113.7')).toBe('203.0.113.7')
  })

  it('counts every request without an address as one visitor', () => {
    const local = visitor()

    expect(visitor('')).toBe(local)
    expect(visitor('not an address')).toBe(local)
    expect(visitor('203.0.113.7, 10.0.0.1')).toBe(local)
    expect(visitor('203.0.113.7')).not.toBe(local)
  })
})
