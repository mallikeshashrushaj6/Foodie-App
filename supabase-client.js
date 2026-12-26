const config = window.FOODIE_SUPABASE_CONFIG;
const isFileUrl = window.location.protocol === "file:";
const isConfigured =
    config &&
    config.url.startsWith("https://") &&
    !config.url.includes("YOUR_PROJECT_ID") &&
    config.anonKey &&
    !config.anonKey.includes("YOUR_SUPABASE_ANON_KEY");

if (isConfigured && window.supabase && window.supabase.createClient) {
    if (isFileUrl) {
        window.foodieSupabase = null;
        window.foodieSupabaseMenu = window.supabase.createClient(config.url, config.anonKey, {
            auth: {
                persistSession: false,
                autoRefreshToken: false,
                detectSessionInUrl: false
            }
        });
        window.foodieSupabaseConfigError =
            "To sign in or place orders, double-click Start Foodie.bat, then open http://localhost:8000/index.html.";
    } else {
        window.foodieSupabase = window.supabase.createClient(config.url, config.anonKey);
        window.foodieSupabaseMenu = window.foodieSupabase;
        window.foodieSupabaseConfigError = "";
    }
} else {
    window.foodieSupabase = null;
    window.foodieSupabaseMenu = null;
    window.foodieSupabaseConfigError = isConfigured
        ? "The Supabase library did not load. Check your internet connection and reload."
        : "Set your Supabase project URL and anon key in supabase-config.js to enable login and checkout.";
}
