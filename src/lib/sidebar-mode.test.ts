import { describe, it, expect } from 'vitest'
import { isNavItemVisible, parseSidebarMode } from './sidebar-mode'

describe('sidebar-mode (Small Hotel Mode)', () => {
  it('defaults to smallHotelMode = true when settings are empty', () => {
    const pref = parseSidebarMode(null)
    expect(pref.smallHotelMode).toBe(true)
    expect(pref.enabledModules).toEqual([])
  })

  it('hides advanced modules (menu, blog, leads, cashbook, etc.) in smallHotelMode unless enabled', () => {
    const pref = parseSidebarMode({ smallHotelMode: true, enabledModules: ['menu'] })
    expect(isNavItemVisible('help', pref)).toBe(true)
    expect(isNavItemVisible('overview', pref)).toBe(true)
    expect(isNavItemVisible('bookings', pref)).toBe(true)
    expect(isNavItemVisible('customers', pref)).toBe(true)
    expect(isNavItemVisible('rooms', pref)).toBe(true)
    expect(isNavItemVisible('services', pref)).toBe(true)
    expect(isNavItemVisible('channels', pref)).toBe(true)
    expect(isNavItemVisible('coupons', pref)).toBe(true)
    expect(isNavItemVisible('payments', pref)).toBe(true)
    expect(isNavItemVisible('reports', pref)).toBe(true)
    expect(isNavItemVisible('menu', pref)).toBe(true)
    expect(isNavItemVisible('blog', pref)).toBe(false)
    expect(isNavItemVisible('leads', pref)).toBe(false)
    expect(isNavItemVisible('cashbook', pref)).toBe(false)
  })

  it('shows all modules when smallHotelMode is turned off', () => {
    const pref = parseSidebarMode({ smallHotelMode: false })
    expect(isNavItemVisible('blog', pref)).toBe(true)
    expect(isNavItemVisible('leads', pref)).toBe(true)
    expect(isNavItemVisible('cashbook', pref)).toBe(true)
  })
})
