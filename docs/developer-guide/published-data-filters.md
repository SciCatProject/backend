# Published data filters

The v4 `GET /publisheddata` endpoint accepts an optional JSON `filter` query
parameter. In Swagger's **Try it out**, enter the JSON object directly in the
`filter` input. API clients should JSON-serialize and URL-encode the parameter.

```json
{
  "where": {
    "status": "registered",
    "createdAt": { "gte": "2026-10-01T00:00:00.000Z" },
    "metadata.wf_02_data_files_public.value": { "$ne": true }
  },
  "fields": ["doi", "title", "createdAt", "status"],
  "limits": {
    "limit": 20,
    "skip": 0,
    "sort": { "createdAt": "desc" }
  }
}
```

The endpoint returns HTTP 200 with an array of matching publications, subject to
existing visibility restrictions. Anonymous requests are restricted to registered
publications. Authenticated requests retain the existing status/ownership access
rules; supplying a filter never grants additional access.

## Conditions and selected fields

Conditions in `where` are combined with AND. Both MongoDB comparison operators
such as `$gte` and the supported aliases `gte`, `lte`, `gt`, and `lt` can be used.
ISO date strings are converted to dates. Nested metadata can be addressed with
dotted field paths.

In the example, `createdAt` means the publication record's creation time, not its
registration time (`registeredTime`) or an underlying dataset's creation time.
`gte` includes the specified instant. `$ne: true` also matches missing fields,
`null`, and `false`; it does not mean only `false`.

`fields` selects returned fields. Dataset relation loading (`include`) is not
supported by this endpoint.

## Pagination and backward compatibility

Prefer `filter.limits` for pagination and sorting. The standalone `limits` query
parameter remains optional and accepts the same JSON pagination object:

```json
{ "limit": 20, "skip": 0, "order": "createdAt:desc" }
```

| Request                            | Pagination used                         |
| ---------------------------------- | --------------------------------------- |
| Neither pagination object supplied | Limit 100, skip 0, no explicit sort     |
| Only standalone `limits`           | Standalone object                       |
| Only `filter.limits`               | Nested object                           |
| Both supplied                      | `filter.limits`; objects are not merged |

`limit` is a property of the pagination object, not a standalone query parameter.
Use `sort` with field names and `asc`/`desc` values, or legacy `order` with
`field:direction` syntax. **`order` is legacy and deprecated; migrate to `sort`.**
When both are supplied, `sort` takes precedence as a whole (including an empty
`sort` object); the sort specifications are not merged. `order` remains supported
as a fallback only when `sort` is absent.

For example, migrate from `{"order":"createdAt:desc"}` to
`{"sort":{"createdAt":"desc"}}` inside either pagination object. The precedence
rule is implemented in the shared pagination helper and also applies to other
endpoints using that helper.

## Count endpoint

The v4 `GET /publisheddata/count` endpoint accepts a JSON `filter` containing
`where` and optional `limits.limit` and `limits.skip`. These pagination options
apply to the count itself. Projection and sorting have no effect. The response is
HTTP 200 with an object such as `{ "count": 12 }`.

This documentation update does not change validation or error handling, deprecated
v3 endpoints, stored data, or response shapes. No migration is required.
