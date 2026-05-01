import { createClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY!;
const sb = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });

async function main() {
  const { data: buckets } = await sb.storage.listBuckets();
  console.log("existing buckets:", buckets?.map((b) => b.name));
  if (buckets?.find((b) => b.name === "statements")) {
    console.log("statements bucket already exists");
    return;
  }
  const { data, error } = await sb.storage.createBucket("statements", { public: false });
  if (error) throw new Error(error.message);
  console.log("created bucket:", data);
}
main().catch((e) => { console.error(e); process.exit(1); });
