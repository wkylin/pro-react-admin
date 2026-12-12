import { controlPlaneInvariants } from '@features/administration/controlPlane'

/**
 * Enterprise is a control plane, not another admin gallery.
 * `modules` is the only business list this entry may mount.
 * `invariants` are enforced by server/enterprise and explained on the workspace home.
 */
export const enterpriseProduct = {
  id: 'enterprise',
  modules: ['administration'] as const,
  invariants: controlPlaneInvariants,
}
