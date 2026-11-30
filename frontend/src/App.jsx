
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

const API = "http://localhost:8000";

const LANGS = {
  English: "en-IN",
  తెలుగు: "te-IN",
  हिन्दी: "hi-IN",
  தமிழ்: "ta-IN",
  ಕನ್ನಡ: "kn-IN",
  മലയാളം: "ml-IN",
  বাংলা: "bn-IN",
  मराठी: "mr-IN",
  ગુજરાતી: "gu-IN",
  ਪੰਜਾਬੀ: "pa-IN",
  ଓଡ଼ିଆ: "od-IN",
  অসমীয়া: "as-IN",
  اردو: "ur-IN"
};

const UNITS = [
  "pieces", "packets", "kg", "grams", "litres", "ml",
  "bottles", "boxes", "dozens", "bags", "cartons",
  "bundles", "cups", "pairs", "tonnes"
];

const copy = {
  English: {
    home: "Overview",
    ledger: "Customers",
    stock: "Inventory",
    transactions: "Transactions",
    help: "How to use VANIKA",
    welcome: "Your business, your language, your voice.",
    customers: "Customers",
    products: "Products",
    records: "Transactions",
    dues: "Customer dues",
    addCustomer: "Add customer",
    addProduct: "Add product",
    save: "Save",
    cancel: "Cancel",
    name: "Name",
    phone: "Phone number",
    product: "Product",
    quantity: "Quantity",
    amount: "Amount (₹)",
    unit: "Unit",
    aliases: "Other names (comma separated)",
    threshold: "Low stock alert at",
    voice: "Talk to VANIKA",
    type: "Or type a command",
    refresh: "Refresh",
    logout: "Logout",
    empty: "Nothing here yet.",
    low: "Low stock",
    available: "In stock",
    recordSale: "Record sale",
    payment: "Receive payment",
    credit: "Add customer credit",
    purchase: "Restock",
    tutorial: "Quick guide",
    step1: "Add your customers and products.",
    step2: "Use the microphone or type a request in your language.",
    step3: "Review the details and confirm before saving.",
    confirm: "Confirm and save",
    login: "Login",
    register: "Create account",
    owner: "Owner name",
    shop: "Shop name",
    password: "Password",
    mobile: "Mobile number or email",
    language: "Language",
    recent: "Recent activity",
    all: "All activity",
    search: "Search"
  }
};

const t = (lang, key) =>
  (copy[lang] || copy.English)[key] || copy.English[key] || key;

const money = n =>
  `₹${Number(n || 0).toLocaleString("en-IN", {
    maximumFractionDigits: 2
  })}`;

const headers = token => ({
  Authorization: `Bearer ${token}`
});

async function request(path, token, options = {}) {
  const res = await fetch(`${API}${path}`, {
    ...options,
    headers: {
      ...(options.body instanceof FormData
        ? {}
        : { "Content-Type": "application/json" }),
      ...headers(token),
      ...(options.headers || {})
    }
  });

  const data = await res.json().catch(() => ({}));

  if (res.status === 401) {
    throw new Error("Your session expired. Please log in again.");
  }

  if (!res.ok) {
    throw new Error(
      typeof data.detail === "string"
        ? data.detail
        : "Request failed."
    );
  }

  return data;
}

function Logo({ small = false }) {
  return (
    <div
      className={`brand-mark ${small ? "small" : ""}`}
      aria-label="VANIKA AI"
    >
      <span>V</span>
      <i>✦</i>
    </div>
  );
}

export default function App() {
  const [token, setToken] = useState(
    () => sessionStorage.getItem("vanika_token") || ""
  );

  const [shop, setShop] = useState(() => {
    try {
      return JSON.parse(sessionStorage.getItem("vanika_shop") || "null");
    } catch {
      return null;
    }
  });

  const [mode, setMode] = useState("login");

  const [auth, setAuth] = useState({
    owner_name: "",
    shop_name: "",
    mobile: "",
    email: "",
    password: "",
    preferred_language: "English"
  });

  const [lang, setLang] = useState("English");
  const [page, setPage] = useState("home");

  const [customers, setCustomers] = useState([]);
  const [items, setItems] = useState([]);
  const [transactions, setTransactions] = useState([]);
  const [summary, setSummary] = useState({});

  const audioRef = useRef(null);
  const speechRequestRef = useRef(0);

  const [speaking, setSpeaking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const [form, setForm] = useState(null);
  const [voiceText, setVoiceText] = useState("");
  const [transcript, setTranscript] = useState("");
  const [pending, setPending] = useState(null);
  const [listening, setListening] = useState(false);
  const [tutorial, setTutorial] = useState(0);

  const [tx, setTx] = useState({
    customer_id: "",
    item_id: "",
    quantity: "",
    amount: ""
  });

  const tr = key => t(lang, key);

  const logout = useCallback(() => {
    stopSpeaking();
    sessionStorage.clear();
    setToken("");
    setShop(null);
    setCustomers([]);
    setItems([]);
    setTransactions([]);
    setSummary({});
    setPending(null);
  }, []);

  const load = useCallback(async () => {
    if (!token) return;

    setBusy(true);
    setError("");

    try {
      const [c, i, x, s] = await Promise.all([
        request("/customers", token),
        request("/items", token),
        request("/transactions", token),
        request("/summary", token)
      ]);

      setCustomers(c);
      setItems(i);
      setTransactions(x);
      setSummary(s);
    } catch (e) {
      setError(e.message);

      if (e.message.includes("session expired")) {
        logout();
      }
    } finally {
      setBusy(false);
    }
  }, [token, logout]);

  useEffect(() => {
    if (token) load();
  }, [token, load]);

  useEffect(() => {
    if (shop?.preferred_language) {
      const found = Object.keys(LANGS).find(
        k =>
          k === shop.preferred_language ||
          LANGS[k] === shop.preferred_language
      );

      if (found) setLang(found);
    }
  }, [shop]);

  function stopSpeaking() {
    speechRequestRef.current += 1;

    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
      audioRef.current = null;
    }

    setSpeaking(false);
  }

  async function speak(text) {
    stopSpeaking();

    const requestId = speechRequestRef.current;
    let audioUrl = null;

    try {
      const code = LANGS[lang] || "en-IN";
      let translated = text;

      if (code !== "en-IN") {
        const a = await fetch(`${API}/voice/translate`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            text,
            target_language_code: code
          })
        });

        if (requestId !== speechRequestRef.current) return;

        if (a.ok) {
          const d = await a.json();
          translated = d.translated_text || text;
        }
      }

      const r = await fetch(`${API}/voice/speak`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          text: translated,
          language_code: code
        })
      });

      if (requestId !== speechRequestRef.current) return;

      const d = await r.json();

      if (!r.ok || !d.audio) {
        throw new Error("Speech unavailable");
      }

      const bytes = Uint8Array.from(
        atob(d.audio),
        c => c.charCodeAt(0)
      );

      audioUrl = URL.createObjectURL(
        new Blob([bytes], { type: "audio/mpeg" })
      );

      const audio = new Audio(audioUrl);
      audioRef.current = audio;

      audio.onended = () => {
        URL.revokeObjectURL(audioUrl);

        if (audioRef.current === audio) {
          audioRef.current = null;
          setSpeaking(false);
        }
      };

      audio.onerror = () => {
        URL.revokeObjectURL(audioUrl);

        if (audioRef.current === audio) {
          audioRef.current = null;
          setSpeaking(false);
        }
      };

      if (requestId !== speechRequestRef.current) {
        URL.revokeObjectURL(audioUrl);
        return;
      }

      setSpeaking(true);
      await audio.play();
    } catch (e) {
      if (audioUrl) URL.revokeObjectURL(audioUrl);

      if (requestId === speechRequestRef.current) {
        setSpeaking(false);
        setNotice(text);
      }
    }
  }

  async function authSubmit(e) {
    e.preventDefault();
    setBusy(true);
    setError("");

    try {
      const endpoint =
        mode === "register" ? "/auth/register" : "/auth/login";

      const body =
        mode === "register"
          ? {
              ...auth,
              owner_name: auth.owner_name.trim(),
              shop_name: auth.shop_name.trim(),
              mobile: auth.mobile.trim(),
              email: auth.email.trim() || null
            }
          : {
              mobile: auth.mobile.trim(),
              password: auth.password
            };

      const r = await fetch(API + endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body)
      });

      const d = await r.json();

      if (!r.ok) {
        throw new Error(d.detail || "Could not sign in.");
      }

      sessionStorage.setItem("vanika_token", d.access_token);
      sessionStorage.setItem("vanika_shop", JSON.stringify(d.shop));

      setToken(d.access_token);
      setShop(d.shop);

      setLang(
        Object.keys(LANGS).find(
          k => k === d.shop.preferred_language
        ) || "English"
      );
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }

  async function saveEntity(e) {
    e.preventDefault();

    const isCustomer = form.kind === "customer";
    const editing = !!form.id;
    const path = isCustomer ? "/customers" : "/items";

    const payload = isCustomer
      ? {
          name: form.name,
          phone: form.phone || null
        }
      : {
          name: form.name,
          aliases: (form.aliases || "")
            .split(",")
            .map(x => x.trim())
            .filter(Boolean),
          stock_qty: Number(form.stock_qty || 0),
          unit: (form.unit || "pieces").trim(),
          low_stock_threshold: Number(
            form.low_stock_threshold || 0
          )
        };

    try {
      await request(
        editing ? `${path}/${form.id}` : path,
        token,
        {
          method: editing ? "PATCH" : "POST",
          body: JSON.stringify(payload)
        }
      );

      setForm(null);
      setNotice(isCustomer ? "Customer saved." : "Product saved.");
      await load();
    } catch (e) {
      setError(e.message);
    }
  }

  async function removeEntity(kind, id) {
    if (
      !confirm(
        "Delete this record? Records with transaction history cannot be deleted."
      )
    ) {
      return;
    }

    try {
      await request(
        `${kind === "customer" ? "/customers" : "/items"}/${id}`,
        token,
        { method: "DELETE" }
      );

      setNotice("Deleted.");
      await load();
    } catch (e) {
      setError(e.message);
    }
  }

  async function saveTransaction(kind, e) {
    e.preventDefault();

    const body = {
      customer_id: Number(tx.customer_id),
      item_id: Number(tx.item_id),
      quantity: Number(tx.quantity),
      amount: Number(tx.amount)
    };

    if (kind === "payment" || kind === "credit") {
      delete body.item_id;
    }

    if (kind === "purchase") {
      delete body.customer_id;
    }

    try {
      await request(
        kind === "sale"
          ? "/sales"
          : kind === "payment"
            ? "/payments"
            : kind === "credit"
              ? "/credit"
              : "/purchases",
        token,
        {
          method: "POST",
          body: JSON.stringify(body)
        }
      );

      setTx({
        customer_id: "",
        item_id: "",
        quantity: "",
        amount: ""
      });

      setForm(null);
      setNotice("Transaction saved successfully.");
      await load();
    } catch (e) {
      setError(e.message);
    }
  }

  async function runCommand(text) {
    stopSpeaking();
    setTranscript(text);
    setError("");
    setNotice("");
    setPending(null);

    try {
      const d = await request("/voice/understand", token, {
        method: "POST",
        body: JSON.stringify({ raw_text: text })
      });

      if (d.needs_clarification) {
        const msg =
          d.clarification || "Please provide more details.";

        setError(msg);
        speak(msg);
        return;
      }

      const c = customers.find(x => x.id === d.customer_id);
      const i = items.find(x => x.id === d.item_id);

      const p = {
        ...d,
        customer: c?.name,
        item: i?.name
      };

      if (
        [
          "add_credit",
          "record_payment",
          "record_sale",
          "record_purchase"
        ].includes(d.intent)
      ) {
        if (
          (
            ["add_credit", "record_payment", "record_sale"].includes(
              d.intent
            ) &&
            !c
          ) ||
          (
            ["record_sale", "record_purchase"].includes(d.intent) &&
            !i
          ) ||
          (
            ["record_sale", "record_purchase"].includes(d.intent) &&
            !d.quantity
          ) ||
          !d.amount
        ) {
          setError(
            "Please say the customer or product, quantity and amount clearly."
          );
          return;
        }

        setPending(p);
      } else if (d.intent === "check_balance" && c) {
        const msg = `${c.name}'s outstanding balance is ${money(c.balance)}.`;
        setNotice(msg);
        speak(msg);
      } else if (d.intent === "check_stock") {
        let msg = "";

        if (d.scope === "low") {
          const lowItems = items.filter(
            x =>
              Number(x.stock_qty) <=
              Number(x.low_stock_threshold)
          );

          msg = lowItems.length
            ? "Low stock items: " +
              lowItems
                .map(x => `${x.name}: ${x.stock_qty} ${x.unit}`)
                .join(". ")
            : "All products have sufficient stock.";
        } else if (d.scope === "all") {
          msg = items.length
            ? items
                .map(x => `${x.name}: ${x.stock_qty} ${x.unit}`)
                .join(". ")
            : "No products have been added yet.";
        } else if (i) {
          msg = `${i.name}: ${i.stock_qty} ${i.unit}.`;

          if (
            Number(i.stock_qty) <=
            Number(i.low_stock_threshold)
          ) {
            msg += " This product is low in stock.";
          }
        } else {
          msg = "Please specify a product.";
        }

        setNotice(msg);
        speak(msg);
      } else if (d.intent === "get_summary") {
        const msg = `You have ${customers.length} customers and ${items.length} products.`;
        setNotice(msg);
        speak(msg);
      } else {
        setError("That voice action is not available yet. No data was changed.");
      }
    } catch (e) {
      setError(e.message);
    }
  }

  async function confirmVoice() {
    const p = pending;

    const map = {
      add_credit: [
        "/credit",
        { customer_id: p.customer_id, amount: p.amount }
      ],
      record_payment: [
        "/payments",
        { customer_id: p.customer_id, amount: p.amount }
      ],
      record_sale: [
        "/sales",
        {
          customer_id: p.customer_id,
          item_id: p.item_id,
          quantity: p.quantity,
          amount: p.amount
        }
      ],
      record_purchase: [
        "/purchases",
        {
          item_id: p.item_id,
          quantity: p.quantity,
          amount: p.amount
        }
      ]
    };

    const [url, body] = map[p.intent];

    try {
      await request(url, token, {
        method: "POST",
        body: JSON.stringify(body)
      });

      setPending(null);
      setNotice("Saved successfully.");
      await load();
      speak("Your transaction has been saved.");
    } catch (e) {
      setError(e.message);
    }
  }

  async function listen() {
    if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) {
      setError("Use Chrome or Edge and allow microphone access.");
      return;
    }

    let stream;

    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: true
      });

      setListening(true);

      const rec = new MediaRecorder(stream);
      const chunks = [];

      rec.ondataavailable = e => {
        if (e.data.size) chunks.push(e.data);
      };

      rec.onstop = async () => {
        stream.getTracks().forEach(t => t.stop());
        setListening(false);

        try {
          const fd = new FormData();

          fd.append(
            "file",
            new Blob(chunks, {
              type: rec.mimeType || "audio/webm"
            }),
            "voice.webm"
          );

          fd.append("language_code", "unknown");

          const r = await fetch(`${API}/voice/transcribe`, {
            method: "POST",
            headers: headers(token),
            body: fd
          });

          const d = await r.json();

          if (!r.ok) {
            throw new Error(d.detail || "Transcription failed");
          }

          const text = d.transcript || d.text || "";

          if (!text) {
            throw new Error("No speech detected.");
          }

          runCommand(text);
        } catch (e) {
          setError(e.message);
        }
      };

      rec.start();

      setTimeout(() => {
        if (rec.state !== "inactive") rec.stop();
      }, 6000);
    } catch (e) {
      stream?.getTracks().forEach(t => t.stop());
      setListening(false);
      setError("Microphone permission was not granted.");
    }
  }

  const totalDues = customers.reduce(
    (n, c) => n + Number(c.balance || 0),
    0
  );

  const sorted = useMemo(
    () =>
      [...transactions].sort(
        (a, b) =>
          new Date(b.created_at || 0) -
          new Date(a.created_at || 0)
      ),
    [transactions]
  );

  const title = {
    home: tr("home"),
    ledger: tr("customers"),
    stock: tr("stock"),
    transactions: tr("transactions"),
    help: tr("help")
  }[page];

  if (!token) {
    return (
      <div className="auth-screen">
        <div className="auth-card">
          <Logo />
          <p className="eyebrow">
            YOUR BUSINESS. YOUR LANGUAGE. YOUR VOICE.
          </p>

          <h1>
            {mode === "login" ? tr("login") : tr("register")}
          </h1>

          <p className="muted">
            A simpler way to run your shop.
          </p>

          <form onSubmit={authSubmit} className="stack">
            {mode === "register" && (
              <>
                <input
                  required
                  placeholder={tr("owner")}
                  value={auth.owner_name}
                  onChange={e =>
                    setAuth({
                      ...auth,
                      owner_name: e.target.value
                    })
                  }
                />

                <input
                  required
                  placeholder={tr("shop")}
                  value={auth.shop_name}
                  onChange={e =>
                    setAuth({
                      ...auth,
                      shop_name: e.target.value
                    })
                  }
                />

                <input
                  type="email"
                  placeholder="Email (optional)"
                  value={auth.email}
                  onChange={e =>
                    setAuth({
                      ...auth,
                      email: e.target.value
                    })
                  }
                />

                <select
                  value={auth.preferred_language}
                  onChange={e =>
                    setAuth({
                      ...auth,
                      preferred_language: e.target.value
                    })
                  }
                >
                  {Object.keys(LANGS).map(x => (
                    <option key={x}>{x}</option>
                  ))}
                </select>
              </>
            )}

            <input
              required
              placeholder={tr("mobile")}
              value={auth.mobile}
              onChange={e =>
                setAuth({
                  ...auth,
                  mobile: e.target.value
                })
              }
            />

            <input
              required
              minLength={8}
              type="password"
              placeholder={tr("password")}
              value={auth.password}
              onChange={e =>
                setAuth({
                  ...auth,
                  password: e.target.value
                })
              }
            />

            {error && <p className="error">{error}</p>}

            <button disabled={busy} className="primary">
              {busy
                ? "Please wait…"
                : mode === "login"
                  ? tr("login")
                  : tr("register")}
            </button>
          </form>

          <button
            className="text-button"
            onClick={() => {
              setMode(mode === "login" ? "register" : "login");
              setError("");
            }}
          >
            {mode === "login"
              ? "New here? Create an account"
              : "Already registered? Login"}
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="brand">
          <Logo small />
          <div>
            <b>VANIKA AI</b>
            <small>Business companion</small>
          </div>
        </div>

        <div className="side-label">WORKSPACE</div>

        {[
          ["home", "⌂"],
          ["ledger", "♙"],
          ["stock", "▦"],
          ["transactions", "↔"],
          ["help", "✦"]
        ].map(([id, ic]) => (
          <button
            key={id}
            className={`nav-item ${page === id ? "active" : ""}`}
            onClick={() => setPage(id)}
          >
            <span>{ic}</span>
            {({
              home: tr("home"),
              ledger: tr("ledger"),
              stock: tr("stock"),
              transactions: tr("transactions"),
              help: tr("help")
            })[id]}
          </button>
        ))}

        <div className="sidebar-bottom">
          <div className="avatar">
            {(shop?.owner_name || "S")[0]}
          </div>

          <div className="shop-meta">
            <b>{shop?.owner_name || "Shop owner"}</b>
            <small>{shop?.shop_name || "My shop"}</small>
            <button onClick={logout}>
              ↪ {tr("logout")}
            </button>
          </div>
        </div>
      </aside>

      <main className="main-area">
        <header className="topbar">
          <div>
            <p className="muted">
              Welcome back, {shop?.owner_name || "Shop owner"}
            </p>
            <h1>{title}</h1>
          </div>

          <div className="top-actions">
            <select
              value={lang}
              onChange={e => setLang(e.target.value)}
              aria-label="Interface language"
            >
              {Object.keys(LANGS).map(x => (
                <option key={x}>{x}</option>
              ))}
            </select>

            <button
              className="secondary"
              onClick={load}
              disabled={busy}
            >
              ↻ {tr("refresh")}
            </button>
          </div>
        </header>

        {error && (
          <div className="alert error">
            {error}
            <button onClick={() => setError("")}>×</button>
          </div>
        )}

        {notice && (
          <div className="alert success">
            {notice}
            <button onClick={() => setNotice("")}>×</button>
          </div>
        )}

        {page === "home" && (
          <>
            <section className="hero">
              <div className="hero-copy">
                <span className="pill">
                  ✦ YOUR AI BUSINESS PARTNER
                </span>

                <h2>
                  Run your shop.
                  <br />
                  <em>Just say the word.</em>
                </h2>

                <p>{tr("welcome")}</p>

                <div className="voice-actions">
                  <button
                    className={`mic ${listening ? "recording" : ""}`}
                    onClick={listen}
                    aria-label="Start voice command"
                  >
                    {listening ? "■" : "🎙"}
                  </button>

                  <span>
                    {listening
                      ? "Listening…"
                      : speaking
                        ? "VANIKA is speaking…"
                        : tr("voice")}

                    <small>
                      Speak naturally in your selected language
                    </small>
                  </span>

                  {speaking && (
                    <button
                      type="button"
                      className="stop-speaking"
                      onClick={stopSpeaking}
                    >
                      ■ Stop speaking
                    </button>
                  )}
                </div>

                <form
                  className="command"
                  onSubmit={e => {
                    e.preventDefault();

                    if (voiceText.trim()) {
                      runCommand(voiceText.trim());
                    }

                    setVoiceText("");
                  }}
                >
                  <input
                    value={voiceText}
                    onChange={e => setVoiceText(e.target.value)}
                    placeholder={tr("type")}
                  />

                  <button className="primary">Send</button>
                </form>

                {transcript && (
                  <p className="transcript">
                    Heard: {transcript}
                  </p>
                )}

                {pending && (
                  <div className="confirm-card">
                    <b>Review before saving</b>

                    <p>
                      {pending.intent.replaceAll("_", " ")} ·{" "}
                      {pending.customer || pending.item || ""} ·{" "}
                      {pending.quantity || ""} ·{" "}
                      {money(pending.amount)}
                    </p>

                    <button
                      className="primary"
                      onClick={confirmVoice}
                    >
                      {tr("confirm")}
                    </button>

                    <button
                      className="secondary"
                      onClick={() => setPending(null)}
                    >
                      Cancel
                    </button>
                  </div>
                )}
              </div>

              <div className="hero-art">
                <img
                  src="/vanika-shop-illustration.png"
                  alt="Illustration of a shopkeeper using VANIKA AI to manage her store"
                />
              </div>
            </section>

            <div className="stats-grid">
              {[
                [tr("customers"), summary.total_customers ?? customers.length, "♙"],
                [tr("products"), summary.total_products ?? items.length, "▦"],
                [tr("records"), summary.total_transactions ?? transactions.length, "↔"],
                [tr("dues"), money(totalDues), "₹"]
              ].map(([a, b, c]) => (
                <article className="stat" key={a}>
                  <span>{c}</span>
                  <small>{a}</small>
                  <strong>{b}</strong>
                </article>
              ))}
            </div>

            <section className="panel">
              <div className="panel-head">
                <div>
                  <h3>{tr("recent")}</h3>
                  <p className="muted">
                    Latest updates from your shop
                  </p>
                </div>

                <button
                  className="text-button"
                  onClick={() => setPage("transactions")}
                >
                  View all →
                </button>
              </div>

              <Activity
                rows={sorted.slice(0, 5)}
                customers={customers}
                items={items}
              />
            </section>
          </>
        )}

        {page === "ledger" && (
          <section className="panel">
            <div className="panel-head">
              <div>
                <h3>{tr("customers")}</h3>
                <p className="muted">
                  Manage customer details and outstanding balances
                </p>
              </div>

              <button
                className="primary"
                onClick={() =>
                  setForm({
                    kind: "customer",
                    name: "",
                    phone: ""
                  })
                }
              >
                ＋ {tr("addCustomer")}
              </button>
            </div>

            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>{tr("name")}</th>
                    <th>{tr("phone")}</th>
                    <th>Balance</th>
                    <th>Actions</th>
                  </tr>
                </thead>

                <tbody>
                  {customers.map(c => (
                    <tr key={c.id}>
                      <td><b>{c.name}</b></td>
                      <td>{c.phone || "—"}</td>
                      <td>{money(c.balance)}</td>
                      <td>
                        <button
                          className="link"
                          onClick={() =>
                            setForm({ kind: "customer", ...c })
                          }
                        >
                          Edit
                        </button>

                        <button
                          className="link danger-text"
                          onClick={() =>
                            removeEntity("customer", c.id)
                          }
                        >
                          Delete
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>

              {!customers.length && <Empty />}
            </div>
          </section>
        )}

        {page === "stock" && (
          <section className="panel">
            <div className="panel-head">
              <div>
                <h3>{tr("stock")}</h3>
                <p className="muted">
                  Keep track of products and stock levels
                </p>
              </div>

              <button
                className="primary"
                onClick={() =>
                  setForm({
                    kind: "item",
                    name: "",
                    aliases: "",
                    stock_qty: 0,
                    unit: "pieces",
                    low_stock_threshold: 5
                  })
                }
              >
                ＋ {tr("addProduct")}
              </button>
            </div>

            <div className="product-grid">
              {items.map(i => (
                <article className="product-card" key={i.id}>
                  <div className="product-icon">▦</div>

                  <div className="product-info">
                    <b>{i.name}</b>

                    <small>
                      {(i.aliases || []).join(", ") ||
                        "No alternate names"}
                    </small>

                    <strong>
                      {i.stock_qty} {i.unit}
                    </strong>

                    <span
                      className={`stock-tag ${
                        Number(i.stock_qty) <=
                        Number(i.low_stock_threshold)
                          ? "low"
                          : ""
                      }`}
                    >
                      {Number(i.stock_qty) <=
                      Number(i.low_stock_threshold)
                        ? tr("low")
                        : tr("available")}
                    </span>
                  </div>

                  <div className="row-actions">
                    <button
                      className="link"
                      onClick={() =>
                        setForm({
                          kind: "item",
                          ...i,
                          aliases: (i.aliases || []).join(", ")
                        })
                      }
                    >
                      Edit
                    </button>

                    <button
                      className="link danger-text"
                      onClick={() => removeEntity("item", i.id)}
                    >
                      Delete
                    </button>
                  </div>
                </article>
              ))}

              {!items.length && <Empty />}
            </div>
          </section>
        )}

        {page === "transactions" && (
          <section className="panel">
            <div className="panel-head">
              <div>
                <h3>{tr("all")}</h3>
                <p className="muted">
                  Sales, payments, credit and stock purchases
                </p>
              </div>

              <div className="action-wrap">
                {[
                  ["sale", tr("recordSale")],
                  ["payment", tr("payment")],
                  ["credit", tr("credit")],
                  ["purchase", tr("purchase")]
                ].map(([k, label]) => (
                  <button
                    key={k}
                    className="secondary"
                    onClick={() => setForm({ kind: k })}
                  >
                    ＋ {label}
                  </button>
                ))}
              </div>
            </div>

            <Activity
              rows={sorted}
              customers={customers}
              items={items}
            />
          </section>
        )}

        {page === "help" && (
          <section className="panel tutorial">
            <div className="panel-head">
              <div>
                <h3>{tr("tutorial")}</h3>
                <p className="muted">
                  A quick walkthrough to get started
                </p>
              </div>

              <span className="pill">
                STEP {tutorial + 1} / 3
              </span>
            </div>

            <img
              src="/vanika-shop-illustration.png"
              alt="VANIKA AI shop guide"
            />

            <div className="tutorial-step">
              <span>0{tutorial + 1}</span>

              <div>
                <h3>
                  {[
                    tr("step1"),
                    tr("step2"),
                    tr("step3")
                  ][tutorial]}
                </h3>

                <p className="muted">
                  {[
                    "Open Customers and Inventory to add your shop records.",
                    "Tap the microphone or type a command. VANIKA understands supported Indian languages.",
                    "Check the customer, product, quantity and amount. Confirm to save safely."
                  ][tutorial]}
                </p>
              </div>
            </div>

            <div className="tutorial-controls">
              <button
                className="secondary"
                disabled={tutorial === 0}
                onClick={() => setTutorial(tutorial - 1)}
              >
                Back
              </button>

              <button
                className="primary"
                onClick={() =>
                  setTutorial(tutorial === 2 ? 0 : tutorial + 1)
                }
              >
                {tutorial === 2 ? "Start again" : "Next step"}
              </button>
            </div>
          </section>
        )}

        <footer>
          VANIKA AI · Your Business. Your Language. Your Voice.
        </footer>
      </main>

      {form && (
        <div
          className="modal-backdrop"
          onMouseDown={e => {
            if (e.target === e.currentTarget) setForm(null);
          }}
        >
          <form
            className="modal"
            onSubmit={
              form.kind === "customer" || form.kind === "item"
                ? saveEntity
                : e => saveTransaction(form.kind, e)
            }
          >
            <div className="panel-head">
              <h3>
                {form.id ? "Edit" : "Add"}{" "}
                {form.kind === "customer"
                  ? "customer"
                  : form.kind === "item"
                    ? "product"
                    : form.kind}
              </h3>

              <button
                type="button"
                className="close"
                onClick={() => setForm(null)}
              >
                ×
              </button>
            </div>

            {(form.kind === "customer" ||
              form.kind === "item") && (
              <>
                <label>
                  {tr("name")}

                  <input
                    required
                    value={form.name || ""}
                    onChange={e =>
                      setForm({
                        ...form,
                        name: e.target.value
                      })
                    }
                  />
                </label>

                {form.kind === "customer" ? (
                  <label>
                    {tr("phone")}

                    <input
                      value={form.phone || ""}
                      onChange={e =>
                        setForm({
                          ...form,
                          phone: e.target.value
                        })
                      }
                    />
                  </label>
                ) : (
                  <>
                    <label>
                      {tr("aliases")}

                      <input
                        value={form.aliases || ""}
                        onChange={e =>
                          setForm({
                            ...form,
                            aliases: e.target.value
                          })
                        }
                      />
                    </label>

                    <div className="form-two">
                      <label>
                        Opening stock

                        <input
                          type="number"
                          min="0"
                          step="any"
                          value={form.stock_qty ?? 0}
                          onChange={e =>
                            setForm({
                              ...form,
                              stock_qty: e.target.value
                            })
                          }
                        />
                      </label>

                      <label>
                        {tr("unit")}

                        <input
                          list="vanika-units"
                          value={form.unit || "pieces"}
                          onChange={e =>
                            setForm({
                              ...form,
                              unit: e.target.value
                            })
                          }
                          placeholder="Choose or type a unit"
                          required
                        />

                        <datalist id="vanika-units">
                          {UNITS.map(u => (
                            <option key={u} value={u} />
                          ))}
                        </datalist>
                      </label>
                    </div>

                    <label>
                      {tr("threshold")}

                      <input
                        type="number"
                        min="0"
                        step="any"
                        value={form.low_stock_threshold ?? 5}
                        onChange={e =>
                          setForm({
                            ...form,
                            low_stock_threshold: e.target.value
                          })
                        }
                      />
                    </label>
                  </>
                )}
              </>
            )}

            {[
              "sale",
              "payment",
              "credit",
              "purchase"
            ].includes(form.kind) && (
              <>
                {["sale", "payment", "credit"].includes(
                  form.kind
                ) && (
                  <label>
                    Customer

                    <select
                      required
                      value={tx.customer_id}
                      onChange={e =>
                        setTx({
                          ...tx,
                          customer_id: e.target.value
                        })
                      }
                    >
                      <option value="">Choose customer</option>

                      {customers.map(c => (
                        <option value={c.id} key={c.id}>
                          {c.name}
                        </option>
                      ))}
                    </select>
                  </label>
                )}

                {["sale", "purchase"].includes(form.kind) && (
                  <label>
                    Product

                    <select
                      required
                      value={tx.item_id}
                      onChange={e =>
                        setTx({
                          ...tx,
                          item_id: e.target.value
                        })
                      }
                    >
                      <option value="">Choose product</option>

                      {items.map(i => (
                        <option value={i.id} key={i.id}>
                          {i.name} · {i.stock_qty} {i.unit}
                        </option>
                      ))}
                    </select>
                  </label>
                )}

                {["sale", "purchase"].includes(form.kind) && (
                  <label>
                    {tr("quantity")}

                    <input
                      required
                      type="number"
                      min="0.001"
                      step="any"
                      value={tx.quantity}
                      onChange={e =>
                        setTx({
                          ...tx,
                          quantity: e.target.value
                        })
                      }
                    />
                  </label>
                )}

                <label>
                  {tr("amount")}

                  <input
                    required
                    type="number"
                    min="0.01"
                    step="0.01"
                    value={tx.amount}
                    onChange={e =>
                      setTx({
                        ...tx,
                        amount: e.target.value
                      })
                    }
                  />
                </label>
              </>
            )}

            <div className="modal-actions">
              <button
                type="button"
                className="secondary"
                onClick={() => setForm(null)}
              >
                {tr("cancel")}
              </button>

              <button className="primary">
                {tr("save")}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

function Empty() {
  return (
    <div className="empty-state">
      <span>✧</span>
      <p>Nothing here yet. Add your first record to get started.</p>
    </div>
  );
}

function Activity({ rows, customers, items }) {
  if (!rows.length) return <Empty />;

  return (
    <div className="activity-list">
      {rows.map(x => {
        const c = customers.find(z => z.id === x.customer_id);
        const i = items.find(z => z.id === x.item_id);

        const label =
          x.type === "sale"
            ? "Sale"
            : x.type === "payment"
              ? "Payment received"
              : x.type === "credit"
                ? "Credit added"
                : "Stock purchase";

        return (
          <div className="activity-row" key={x.id}>
            <div className="activity-icon">
              {x.type === "sale"
                ? "↗"
                : x.type === "payment"
                  ? "✓"
                  : x.type === "credit"
                    ? "＋"
                    : "▦"}
            </div>

            <div className="activity-text">
              <b>{c?.name || i?.name || label}</b>

              <small>
                {label}
                {i && c ? ` · ${i.name}` : ""}
                {x.quantity
                  ? ` · ${x.quantity} ${i?.unit || ""}`
                  : ""}
              </small>
            </div>

            <strong>{money(x.amount)}</strong>
          </div>
        );
      })}
    </div>
  );
}
