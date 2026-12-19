import { chooseDemoLandingRoute } from './landingRoute'

describe('chooseDemoLandingRoute', () => {
  const routes = ['/', '/demo']

  it('resumes an accessible local workflow after sign-in', () => {
    expect(chooseDemoLandingRoute(routes, '/demo')).toBe('/demo')
  })

  it.each(['//another.example', '/demo?debug=1', '/administration\\users', '/missing', '/administration/users'])(
    'does not follow an untrusted destination: %s',
    (requestedRoute) => {
      expect(chooseDemoLandingRoute(routes, requestedRoute)).toBe('/')
    }
  )

  it('falls back to the first granted route or the forbidden page', () => {
    expect(chooseDemoLandingRoute(['/demo'], null)).toBe('/demo')
    expect(chooseDemoLandingRoute([], null)).toBe('/403')
  })
})
