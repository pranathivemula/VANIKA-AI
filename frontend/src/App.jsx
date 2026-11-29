
import { useState } from "react";

const menu = [
  { name: "Home", icon: "⌂" },
  { name: "Ledger", icon: "▤" },
  { name: "Stock", icon: "▦" },
  { name: "Transactions", icon: "↔" },
];

const transactions = [
  { name: "Ravi Kumar", detail: "Credit added", amount: "+₹500", type: "credit" },
  { name: "Product sale", detail: "Rice · 5 kg", amount: "+₹750", type: "sale" },
  { name: "Sita Devi", detail: "Payment received", amount: "₹1,000", type: "payment" },
  { name: "Stock purchase", detail: "Cooking oil · 10 L", amount: "₹1,200", type: "purchase" },
];

function App() {
  
const [active, setActive] = useState("Home");
const [language, setLanguage] = useState("English");
const [listening, setListening] = useState(false);
const [status, setStatus] = useState("idle");
const [transcript, setTranscript] = useState("");
const [extractedData, setExtractedData] = useState(null);
const [showDebug, setShowDebug] = useState(false);
const [errorMessage, setErrorMessage] = useState("");

const languageCodes = {
  English: "en-IN",
  "తెలుగు": "te-IN",
  "हिन्दी": "hi-IN",
  "தமிழ்": "ta-IN",
  "ಕನ್ನಡ": "kn-IN",
  "മലയാളം": "ml-IN",
  "বাংলা": "bn-IN",
  "मराठी": "mr-IN",
  "ગુજરાતી": "gu-IN",
  "ਪੰਜਾਬੀ": "pa-IN",
  "ଓଡ଼ିଆ": "or-IN",
  "অসমীয়া": "as-IN",
  "اردو": "ur-IN",
};

function processCommand(text) {
  const value = text.toLowerCase();
  const amountMatch = value.match(/\d[\d,]*(?:\.\d+)?/);
  const amount = amountMatch
    ? Number(amountMatch[0].replace(/,/g, ""))
    : null;

  let intent = "get_summary";

  if (/udhaar|credit|उधार|బాకీ|ಸಾಲ/.test(value)) {
    intent = "add_credit";
  } else if (/payment|paid|చెల్లించ|भुगतान|जमा/.test(value)) {
    intent = "record_payment";
  } else if (/sale|sold|అమ్మ|बेचा|விற்ற/.test(value)) {
    intent = "record_sale";
  } else if (/purchase|bought|కొనుగోలు|खरीद/.test(value)) {
    intent = "record_purchase";
  } else if (/balance|बाकी कितना|బాకీ ఎంత/.test(value)) {
    intent = "check_balance";
  } else if (/stock|inventory|స్టాక్|माल कितना/.test(value)) {
    intent = "check_stock";
  } else if (/undo|వెనక్కి|वापस करो/.test(value)) {
    intent = "undo_last";
  } else if (/correct|change|సరిచేయి|बदल/.test(value)) {
    intent = "correct_last";
  }

  const customerNames = ["Ravi Kumar", "Sita Devi"];
  const itemNames = ["Rice", "Cooking Oil"];

  const customer = customerNames.find(name =>
    value.includes(name.toLowerCase())
  ) || null;

  const item = itemNames.find(name =>
    value.includes(name.toLowerCase())
  ) || null;

  const quantityMatch = value.match(
    /(\d+(?:\.\d+)?)\s*(kg|kgs|litre|liter|litres|l|pieces|pcs)/
  );

  const result = {
    intent,
    customer,
    item,
    quantity: quantityMatch ? Number(quantityMatch[1]) : null,
    amount,
  };

  setExtractedData(result);
  setShowDebug(true);
  setStatus("idle");

  const reply = amount
    ? `I understood an amount of ${amount} rupees. Please check the details.`
    : "I understood your command. Please check the details.";

  speakReply(reply);
}

function speakReply(message) {
  if (!("speechSynthesis" in window)) return;

  window.speechSynthesis.cancel();

  const speech = new SpeechSynthesisUtterance(message);
  speech.lang = languageCodes[language] || "en-IN";
  speech.rate = 0.9;

  speech.onstart = () => setStatus("speaking");
  speech.onend = () => setStatus("idle");

  window.speechSynthesis.speak(speech);
}

function startListening() {
  const SpeechRecognition =
    window.SpeechRecognition ||
    window.webkitSpeechRecognition;

  if (!SpeechRecognition) {
    setErrorMessage(
      "Voice recognition is unavailable. Please use Chrome or Edge, or type your command."
    );
    return;
  }

  const recognition = new SpeechRecognition();

  recognition.lang = languageCodes[language] || "en-IN";
  recognition.continuous = false;
  recognition.interimResults = true;

  setTranscript("");
  setExtractedData(null);
  setErrorMessage("");
  setListening(true);
  setStatus("listening");

  recognition.onresult = (event) => {
    let finalText = "";
    let temporaryText = "";

    for (let i = event.resultIndex; i < event.results.length; i++) {
      const result = event.results[i];

      if (result.isFinal) {
        finalText += result[0].transcript;
      } else {
        temporaryText += result[0].transcript;
      }
    }

    setTranscript(finalText || temporaryText);

    if (finalText) {
      setTranscript(finalText);
      setStatus("processing");
      processCommand(finalText);
    }
  };

  recognition.onerror = (event) => {
    setErrorMessage("Voice error: " + event.error);
    setListening(false);
    setStatus("idle");
  };

  recognition.onend = () => {
    setListening(false);
    setStatus((current) =>
      current === "listening" ? "idle" : current
    );
  };

  try {
    recognition.start();
  } catch {
    setListening(false);
    setStatus("idle");
    setErrorMessage("Could not start microphone. Please try again.");
  }
}


  const stats = [
    { title: "Today's Sales", value: "₹8,450", icon: "↗", color: "bg-purple-100 text-purple-700" },
    { title: "Today's Expenses", value: "₹2,350", icon: "↘", color: "bg-orange-100 text-orange-700" },
    { title: "Today's Profit", value: "₹6,100", icon: "₹", color: "bg-green-100 text-green-700" },
    { title: "Customer Dues", value: "₹12,500", icon: "◷", color: "bg-blue-100 text-blue-700" },
  ];

  const titles = {
    Home: "Business Overview",
    Ledger: "Customer Ledger",
    Stock: "Inventory Management",
    Transactions: "All Transactions",
  };

  return (
    <div className="min-h-screen bg-[#FAF8FD] text-[#35245B] md:flex">

      {/* SIDEBAR */}
      <aside className="w-full border-b border-purple-100 bg-white p-5 md:min-h-screen md:w-64 md:border-b-0 md:border-r">
        <div className="mb-8 flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#35245B] text-xl font-bold text-white">
            V
          </div>
          <div>
            <h1 className="text-xl font-bold tracking-wide">VANIKA AI</h1>
            <p className="text-xs text-gray-400">Your Business Assistant</p>
          </div>
        </div>

        <p className="mb-3 text-xs font-semibold uppercase tracking-widest text-gray-400">
          Workspace
        </p>

        <nav className="flex gap-2 overflow-x-auto md:flex-col">
          {menu.map((item) => (
            <button
              key={item.name}
              onClick={() => setActive(item.name)}
              className={`flex min-w-fit items-center gap-3 rounded-xl px-4 py-3 text-left transition ${
                active === item.name
                  ? "bg-[#35245B] font-semibold text-white shadow-md"
                  : "text-gray-500 hover:bg-purple-50 hover:text-[#35245B]"
              }`}
            >
              <span className="text-xl">{item.icon}</span>
              <span className="text-sm">{item.name}</span>
            </button>
          ))}
        </nav>

        <div className="mt-8 hidden rounded-2xl bg-[#FAF8FD] p-4 md:block">
          <p className="text-sm font-semibold">Need assistance?</p>
          <p className="mt-1 text-xs leading-5 text-gray-500">
            Let VANIKA help you manage your daily business.
          </p>
          <p className="mt-3 text-xs font-semibold text-[#7656A6]">
            Voice-powered business management
          </p>
        </div>

        <div className="mt-6 flex items-center gap-3 border-t border-purple-100 pt-5">
          <div className="flex h-10 w-10 items-center justify-center rounded-full bg-[#D8C9F0] font-bold">
            S
          </div>
          <div>
            <p className="text-sm font-semibold">Shop Owner</p>
            <p className="text-xs text-gray-400">My Business</p>
          </div>
        </div>
      </aside>

      {/* MAIN CONTENT */}
      <main className="min-w-0 flex-1 p-4 md:p-8">

        {/* HEADER */}
        <header className="mb-8 flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-sm text-gray-400">Welcome back!</p>
            <h2 className="mt-1 text-2xl font-bold md:text-3xl">
              {titles[active]}
            </h2>
            <p className="mt-1 text-sm text-gray-400">
              Here's what's happening with your business today.
            </p>
          </div>

          <select
            value={language}
            onChange={(e) => setLanguage(e.target.value)}
            className="rounded-xl border border-purple-200 bg-white px-4 py-3 text-sm outline-none focus:border-[#7656A6]"
          >
            <option>English</option>
            <option>తెలుగు</option>
            <option>हिन्दी</option>
            <option>தமிழ்</option>
            <option>ಕನ್ನಡ</option>
            <option>മലയാളം</option>
            <option>বাংলা</option>
            <option>मराठी</option>
            <option>ગુજરાતી</option>
            <option>ਪੰਜਾਬੀ</option>
            <option>ଓଡ଼ିଆ</option>
            <option>অসমীয়া</option>
            <option>اردو</option>
          </select>
        </header>

        {/* HOME SCREEN */}
        {active === "Home" && (
          <>
            {/* VOICE ASSISTANT */}
            <section className="mb-8 rounded-3xl bg-[#35245B] p-6 text-white shadow-lg md:p-9">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <span className="rounded-full bg-white/15 px-3 py-1 text-xs">
                    YOUR AI BUSINESS PARTNER
                  </span>
                  <h3 className="mt-4 text-2xl font-bold md:text-3xl">
                    Hello! How can I help you?
                  </h3>
                  <p className="mt-2 text-sm text-purple-200">
                    Speak naturally in your preferred language.
                  </p>
                </div>
                <div className="text-4xl">✦</div>
              </div>

              <div className="mt-7 flex flex-col items-center rounded-2xl border border-white/20 bg-white/10 p-6">
                <button
                  onClick={startListening}
                  className="flex h-20 w-20 items-center justify-center rounded-full bg-white text-3xl text-[#7656A6] shadow-xl transition hover:scale-105"
                >
                  {listening ? "■" : "🎙"}
                </button>

                <p className="mt-4 font-semibold">
                  {status === "listening" ? "Listening..." :
                  status === "processing" ? "Processing..." :
                  status === "speaking" ? "Speaking..." :
                  "Tap to speak"}
                </p>
                <p className="mt-1 text-xs text-purple-200">
                  {listening
                    ? "Voice recognition will be connected next"
                    : "Ask about sales, stock, payments or customers"}
                </p>
              </div>
            </section>
              
{transcript && (
  <div className="mt-4 rounded-xl bg-white p-4 text-[#35245B]">
    <p className="text-xs font-semibold text-gray-400">
      YOUR TRANSCRIPT
    </p>
    <p className="mt-2">{transcript}</p>
  </div>
)}

{errorMessage && (
  <p className="mt-3 rounded-xl bg-red-50 p-3 text-sm text-red-700">
    {errorMessage}
  </p>
)}

{extractedData && (
  <div className="mt-4 rounded-xl bg-white p-4 text-[#35245B]">
    <h4 className="font-bold">Transaction Details</h4>

    <p className="mt-2 text-sm">
      Intent: {extractedData.intent}
    </p>
    <p className="text-sm">
      Customer: {extractedData.customer || "Not identified"}
    </p>
    <p className="text-sm">
      Amount: {extractedData.amount ?? "Not identified"}
    </p>

    <button
      onClick={() => setShowDebug(!showDebug)}
      className="mt-3 text-sm font-semibold text-[#7656A6]"
    >
      {showDebug ? "Hide JSON" : "Show JSON"}
    </button>

    {showDebug && (
      <pre className="mt-3 overflow-x-auto rounded-lg bg-purple-50 p-3 text-xs">
        {JSON.stringify(extractedData, null, 2)}
      </pre>
    )}
  </div>
)}


            {/* BUSINESS SUMMARY */}
            <div className="mb-5 flex items-center justify-between">
              <h3 className="text-lg font-bold">Today's Summary</h3>
              <span className="text-xs text-gray-400">Sample data</span>
            </div>

            <div className="mb-8 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
              {stats.map((stat) => (
                <div
                  key={stat.title}
                  className="rounded-2xl border border-purple-100 bg-white p-5 shadow-sm"
                >
                  <div className="flex items-center justify-between">
                    <p className="text-sm text-gray-500">{stat.title}</p>
                    <span className={`rounded-xl px-3 py-2 ${stat.color}`}>
                      {stat.icon}
                    </span>
                  </div>
                  <h3 className="mt-4 text-2xl font-bold">{stat.value}</h3>
                  <p className="mt-1 text-xs text-gray-400">
                    Demo figures
                  </p>
                </div>
              ))}
            </div>

            {/* RECENT TRANSACTIONS */}
            <section className="rounded-2xl border border-purple-100 bg-white p-5 shadow-sm md:p-6">
              <div className="mb-5 flex items-center justify-between">
                <h3 className="font-bold">Recent Transactions</h3>
                <button
                  onClick={() => setActive("Transactions")}
                  className="text-xs font-semibold text-[#7656A6] hover:underline"
                >
                  View all →
                </button>
              </div>

              <div className="space-y-4">
                {transactions.map((transaction, index) => (
                  <div
                    key={index}
                    className="flex items-center justify-between gap-3 border-b border-gray-100 pb-4 last:border-0 last:pb-0"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-purple-50 text-lg text-[#7656A6]">
                        {transaction.type === "credit" ? "＋" :
                          transaction.type === "sale" ? "↗" :
                          transaction.type === "payment" ? "✓" : "▦"}
                      </div>
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold">
                          {transaction.name}
                        </p>
                        <p className="text-xs text-gray-400">
                          {transaction.detail}
                        </p>
                      </div>
                    </div>
                    <span className="shrink-0 text-sm font-bold">
                      {transaction.amount}
                    </span>
                  </div>
                ))}
              </div>
            </section>
          </>
        )}

        {/* OTHER SCREENS - INITIAL PLACEHOLDERS */}
        {active !== "Home" && (
          <section className="rounded-2xl border border-purple-100 bg-white p-8 shadow-sm">
            <div className="mb-4 text-4xl">
              {menu.find((item) => item.name === active)?.icon}
            </div>
            <h3 className="text-xl font-bold">{titles[active]}</h3>
            <p className="mt-2 text-sm text-gray-500">
              Your {active.toLowerCase()} workspace will appear here.
            </p>
            <p className="mt-4 rounded-xl bg-purple-50 p-4 text-sm text-[#7656A6]">
              Module setup in progress.
            </p>
          </section>
        )}

        <footer className="mt-8 text-center text-xs text-gray-400">
          VANIKA AI · Your Business. Your Language. Your Voice.
        </footer>
      </main>
    </div>
  );
}

export default App;
