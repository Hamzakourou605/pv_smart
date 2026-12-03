import axios from "axios";

const TOKEN_KEY = "df_token";
export const getToken = () => sessionStorage.getItem(TOKEN_KEY);
export const setToken = (t: string | null) => (t ? sessionStorage.setItem(TOKEN_KEY, t) : sessionStorage.removeItem(TOKEN_KEY));

export const api = axios.create({ baseURL: (process.env.REACT_APP_API_URL || "").replace(/\/$/, "") + "/api" });

api.interceptors.request.use((cfg) => {
  const t = getToken();
  if (t) cfg.headers.set("Authorization", `Bearer ${t}`);
  return cfg;
});
api.interceptors.response.use(
  (r) => r,
  (e) => {
    if (e?.response?.status === 401 && !String(e.config?.url).includes("/auth/login")) {
      setToken(null);
      window.location.assign("/login");
    }
    return Promise.reject(e);
  }
);

/** Message lisible pour une erreur FastAPI (string | {message, details} | liste de validation). */
export function errMsg(e: any): string {
  const d = e?.response?.data?.detail;
  if (!d) return e?.message || "Erreur inconnue";
  if (typeof d === "string") return d;
  if (Array.isArray(d)) return d.map((x: any) => x.msg).join(" ; ");
  const det = Array.isArray(d.details) && d.details.length ? " — " + d.details.join(" ; ") : "";
  return (d.message || "Erreur") + det;
}

export async function download(url: string, filename: string, method: "get" | "post" = "get", body?: any) {
  const res = await api.request({ url, method, data: body, responseType: "blob" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(res.data);
  a.download = filename;
  a.click();
  URL.revokeObjectURL(a.href);
}
