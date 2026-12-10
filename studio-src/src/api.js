const csrf = document.querySelector(
  'meta[name="csrf-token"]'
)?.content;

export async function api(action, payload = null, params = {}) {
  const url = new URL(
    "/admin/studio/api.php",
    window.location.origin
  );

  if (payload === null) {
    url.searchParams.set("action", action);

    for (const [key, value] of Object.entries(params)) {
      url.searchParams.set(key, value);
    }
  }

  const response = await fetch(url, {
    method: payload === null ? "GET" : "POST",
    credentials: "same-origin",
    cache: "no-store",
    headers: payload === null ? {} : {
      "Content-Type": "application/json",
      "X-CSRF-Token": csrf
    },
    body: payload === null ? undefined : JSON.stringify({
      action,
      ...payload
    })
  });

  let data;

  try {
    data = await response.json();
  } catch {
    throw new Error(
      "Invalid server response. Check your admin session."
    );
  }

  if (!response.ok || data.error) {
    throw new Error(data.error || "Request failed.");
  }

  return data;
}
