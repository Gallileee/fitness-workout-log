// src/lib/unusedSupabase.js
// supabase-js always loads its Realtime, Storage and Edge Functions clients, about 24 kB of gzipped
// JavaScript. The app uses only sign-in and the database, so vite.config.js puts these in their place.
// To start using one of the services, remove its package from UNUSED_SUPABASE there.
const unused = (service) => new Error(`Supabase ${service} is left out of the build, see UNUSED_SUPABASE in vite.config.js`)

export class RealtimeClient {
  // supabase-js passes the token on at each sign-in and sign-out.
  setAuth() {}
  channel() {
    throw unused("Realtime")
  }
}

export class StorageClient {
  from() {
    throw unused("Storage")
  }
}

export class FunctionsClient {
  constructor() {
    throw unused("Edge Functions")
  }
}

// supabase-js exports these again, so they have to exist.
export class StorageApiError extends Error {}
export class FunctionsError extends Error {}
export class FunctionsHttpError extends FunctionsError {}
export class FunctionsFetchError extends FunctionsError {}
export class FunctionsRelayError extends FunctionsError {}
export const FunctionRegion = {}
