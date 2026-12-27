import { assertListQuery, isRecord, unwrapApiEnvelope, type DataRecord } from '@pro-react-admin/contracts'
import { encodeListQueryParams } from './listQuery.ts'
import type { DataProvider, JsonClient, ResourceDefinitions } from './types.ts'

/** REST uses {items,total} for lists and records for writes, optionally inside {code,data}. */
export function createRestDataProvider<Schema extends { [K in keyof Schema]: DataRecord }>(
  client: JsonClient,
  resources: ResourceDefinitions<Schema>
): DataProvider<Schema> {
  const writable = (resource: keyof Schema) => {
    if (resources[resource].readOnly) throw new Error('Resource is read-only')
  }
  const endpoint = (resource: keyof Schema, id: string) => `${resources[resource].path}/${encodeURIComponent(id)}`
  return {
    async list(resource, query, options) {
      assertListQuery(query)
      const value = unwrapApiEnvelope(
        await client.get(resources[resource].path, encodeListQueryParams(query), {
          cancelDuplicate: false,
          addTimestamp: false,
          ...options,
        })
      )
      if (!isRecord(value) || !Array.isArray(value.items) || !Number.isInteger(value.total) || Number(value.total) < 0)
        throw new Error(`Invalid list response: ${resource}`)
      return { items: value.items.map(resources[resource].parse), total: Number(value.total) }
    },
    async getOne(resource, id, options) {
      return resources[resource].parse(unwrapApiEnvelope(await client.get(endpoint(resource, id), {}, options)))
    },
    async create(resource, input, options) {
      writable(resource)
      return resources[resource].parse(unwrapApiEnvelope(await client.post(resources[resource].path, input, options)))
    },
    async update(resource, id, input, options) {
      writable(resource)
      return resources[resource].parse(unwrapApiEnvelope(await client.patch(endpoint(resource, id), input, options)))
    },
    async remove(resource, id, options) {
      writable(resource)
      unwrapApiEnvelope(await client.delete(endpoint(resource, id), {}, options))
    },
  }
}
