import { createFileRoute } from "@tanstack/react-router";
import { Bot, Copy, Mic, Plus, Send, Sparkles, Trash2 } from "lucide-react";
import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { AppShell, Panel } from "@/components/AppShell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { auth } from "@/lib/firebase";
import {
  setMonthlyGoal,
  stats,
  useMonthlyGoal,
  useRecords,
} from "@/lib/carbon";
import {
  deleteAssistantConversation,
  saveAssistantConversation,
  watchAssistantConversations,
  watchFacilityReports,
  type AssistantConversation,
  type AssistantMessage,
  type FacilityReport,
} from "@/lib/cloud-data";
import { sendAssistantMessage } from "@/lib/assistant-server";
import { seo } from "@/lib/seo";
import { toast } from "sonner";

export const Route = createFileRoute("/assistant")({
  head: () => seo("AI Assistant", "Get practical carbon-reduction guidance."),
  component: Assistant,
});

const suggestions = [
  "Why is my energy emission so high?",
  "How can I cut my transport footprint?",
  "Create a weekly reduction plan",
  "Compare me to the average person",
  "Explain my environmental score",
];
const planItems = [
  "Review one high-emission category this week",
  "Log another footprint record to compare progress",
  "Try one practical low-carbon change",
];
const maxConversationMessages = 40;

function Assistant() {
  const records = useRecords();
  const goal = useMonthlyGoal();
  const summary = stats(records);
  const [facilityReports, setFacilityReports] = useState<FacilityReport[]>([]);
  const [conversations, setConversations] = useState<AssistantConversation[]>(
    [],
  );
  const [activeId, setActiveId] = useState("");
  const [input, setInput] = useState("");
  const [pending, setPending] = useState(false);
  const [checked, setChecked] = useState<boolean[]>([false, false, false]);
  const bottomRef = useRef<HTMLDivElement>(null);
  const uid = auth.currentUser?.uid;

  useEffect(() => {
    if (!uid) return;
    return watchFacilityReports(uid, setFacilityReports, (error) =>
      toast.error(`Unable to load facility context: ${error.message}`),
    );
  }, [uid]);

  useEffect(() => {
    if (!uid) return;
    const prefillKey = `carbontracker.${encodeURIComponent(uid)}.assistant.prefill`;
    const prefill = localStorage.getItem(prefillKey);
    if (prefill) {
      setInput(prefill);
      localStorage.removeItem(prefillKey);
    }
    return watchAssistantConversations(
      uid,
      (saved) => {
        setConversations(saved);
        if (saved.length === 0) {
          const conversation = createConversation();
          setConversations([conversation]);
          setActiveId(conversation.id);
          void saveAssistantConversation(uid, conversation).catch(
            (error: unknown) =>
              toast.error(
                error instanceof Error
                  ? `Unable to create conversation: ${error.message}`
                  : "Unable to create conversation.",
              ),
          );
          return;
        }
        setActiveId((current) =>
          saved.some((conversation) => conversation.id === current)
            ? current
            : (saved[0]?.id ?? ""),
        );
      },
      (error) => toast.error(`Unable to load conversations: ${error.message}`),
    );
  }, [uid]);

  const active = conversations.find(
    (conversation) => conversation.id === activeId,
  );
  const categories = useMemo(
    () => ({
      transport:
        summary.breakdown.find((item) => item.name === "Transport")?.value ?? 0,
      energy:
        summary.breakdown.find((item) => item.name === "Energy")?.value ?? 0,
      lpg: summary.breakdown.find((item) => item.name === "LPG")?.value ?? 0,
      food: summary.breakdown.find((item) => item.name === "Food")?.value ?? 0,
    }),
    [summary.breakdown],
  );
  const topCategory = Object.entries(categories).sort(
    ([, a], [, b]) => b - a,
  )[0];
  const recommendations = [
    topCategory && topCategory[1] > 0
      ? `Focus on ${topCategory[0]} first; it is your largest recorded category.`
      : "Log a few activities so recommendations can use your data.",
    "Set a small weekly change and compare your next records.",
    facilityReports.length
      ? `Your facility reports include ${facilityReports.reduce((sum, report) => sum + report.emissionsKg, 0).toLocaleString()} kg CO₂e.`
      : "Add a facility report if you track business operations.",
  ];
  const potentialSavings = topCategory ? +(topCategory[1] * 0.1).toFixed(1) : 0;

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [active?.messages.length, pending]);

  const persistConversation = (conversation: AssistantConversation) => {
    setConversations((items) =>
      items.map((item) => (item.id === conversation.id ? conversation : item)),
    );
    const user = auth.currentUser;
    if (!user) return;
    void saveAssistantConversation(user.uid, conversation).catch(
      (error: unknown) =>
        toast.error(
          error instanceof Error
            ? `Unable to save conversation: ${error.message}`
            : "Unable to save conversation.",
        ),
    );
  };

  const fallbackMessage = () => {
    if (!topCategory || topCategory[1] === 0) {
      return "I couldn't reach the AI service, and there isn't enough personal data yet to give a specific suggestion. Add a few records in Calculator and try again.";
    }
    return `I couldn't reach the AI service. From your saved records, ${topCategory[0]} is currently your largest category at ${topCategory[1].toFixed(1)} kg CO₂e. Consider one practical change in that area, then log another record to compare.`;
  };

  const send = async (text = input) => {
    const message = text.trim();
    if (!message || pending || !active) return;
    const currentUser = auth.currentUser;
    if (!currentUser) {
      toast.error("Sign in again before sending a message.");
      return;
    }
    const userMessage: AssistantMessage = {
      id: crypto.randomUUID(),
      role: "user",
      text: message,
    };
    const updatedConversation: AssistantConversation = {
      ...active,
      title: active.messages.length === 0 ? message.slice(0, 36) : active.title,
      messages: [...active.messages, userMessage].slice(
        -maxConversationMessages,
      ),
      updatedAt: new Date().toISOString(),
    };
    persistConversation(updatedConversation);
    setInput("");
    setPending(true);
    try {
      const { reply, source } = await sendAssistantMessage({
        data: {
          idToken: await currentUser.getIdToken(),
          message,
          context: {
            latestKg: summary.latest,
            category: categories,
            monthlyTrend: summary.monthly.map((item) => ({
              month: item.month,
              value: item.value,
            })),
            monthlyGoalKg: goal,
            facilityReports: {
              count: facilityReports.length,
              emissionsKg: facilityReports.reduce(
                (sum, report) => sum + report.emissionsKg,
                0,
              ),
            },
          },
        },
      });
      persistConversation({
        ...updatedConversation,
        messages: [
          ...updatedConversation.messages,
          {
            id: crypto.randomUUID(),
            role: "assistant",
            text: reply,
          } satisfies AssistantMessage,
        ].slice(-maxConversationMessages),
        updatedAt: new Date().toISOString(),
      });
      if (source === "fallback") {
        toast.info(
          "EcoBot is using a data-based fallback; AI service is not configured.",
        );
      }
    } catch (error) {
      toast.error(
        error instanceof Error
          ? `AI service unavailable: ${error.message}`
          : "AI service unavailable. Showing a data-based fallback.",
      );
      persistConversation({
        ...updatedConversation,
        messages: [
          ...updatedConversation.messages,
          {
            id: crypto.randomUUID(),
            role: "assistant",
            text: fallbackMessage(),
          } satisfies AssistantMessage,
        ].slice(-maxConversationMessages),
        updatedAt: new Date().toISOString(),
      });
    } finally {
      setPending(false);
    }
  };

  const createNew = () => {
    const conversation = createConversation();
    setConversations((items) => [conversation, ...items]);
    setActiveId(conversation.id);
    const user = auth.currentUser;
    if (!user) return;
    void saveAssistantConversation(user.uid, conversation).catch(
      (error: unknown) =>
        toast.error(
          error instanceof Error
            ? `Unable to create conversation: ${error.message}`
            : "Unable to create conversation.",
        ),
    );
  };

  const deleteConversation = (id: string) => {
    const user = auth.currentUser;
    if (!user) return;
    void deleteAssistantConversation(user.uid, id)
      .then(() => {
        const remaining = conversations.filter(
          (conversation) => conversation.id !== id,
        );
        if (id === activeId) setActiveId(remaining[0]?.id ?? "");
      })
      .catch((error: unknown) =>
        toast.error(
          error instanceof Error
            ? `Unable to delete conversation: ${error.message}`
            : "Unable to delete conversation.",
        ),
      );
  };

  const clearChat = () => {
    if (!active) return;
    persistConversation({
      ...active,
      messages: [],
      updatedAt: new Date().toISOString(),
    });
  };

  const voiceInput = () => {
    type Recognition = {
      lang: string;
      onresult:
        | ((event: {
            results: ArrayLike<ArrayLike<{ transcript: string }>>;
          }) => void)
        | null;
      onerror: (() => void) | null;
      start: () => void;
    };
    const speechWindow = window as Window & {
      SpeechRecognition?: new () => Recognition;
      webkitSpeechRecognition?: new () => Recognition;
    };
    const RecognitionApi =
      speechWindow.SpeechRecognition ?? speechWindow.webkitSpeechRecognition;
    if (!RecognitionApi) {
      toast.error("Voice input is not supported in this browser.");
      return;
    }
    const recognition = new RecognitionApi();
    recognition.lang = "en-IN";
    recognition.onresult = (event) => {
      const transcript = event.results[0]?.[0]?.transcript;
      if (transcript) setInput(transcript);
    };
    recognition.onerror = () =>
      toast.error("Voice input could not be captured.");
    recognition.start();
  };

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    void send();
  };

  return (
    <AppShell
      title="AI Assistant"
      subtitle="Practical carbon guidance grounded in your own records."
      artwork="assistant"
    >
      <div className="grid gap-4 xl:grid-cols-[210px_minmax(0,1fr)_270px]">
        <Panel className="flex flex-col">
          <Button className="mb-3 w-full" onClick={createNew}>
            <Plus className="mr-2 h-4 w-4" /> New chat
          </Button>
          <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            Recent chats
          </p>
          <div className="space-y-1">
            {conversations.map((conversation) => (
              <div
                key={conversation.id}
                className={`group flex items-center gap-1 rounded-lg ${activeId === conversation.id ? "bg-secondary" : "hover:bg-muted"}`}
              >
                <button
                  className="min-w-0 flex-1 truncate px-3 py-2 text-left text-sm"
                  onClick={() => setActiveId(conversation.id)}
                >
                  {conversation.title}
                </button>
                <button
                  className="p-2 text-muted-foreground opacity-0 group-hover:opacity-100"
                  aria-label="Delete conversation"
                  onClick={() => deleteConversation(conversation.id)}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>
          <p className="mt-auto pt-6 text-xs text-muted-foreground">
            Conversations are private to your Firestore account.
          </p>
        </Panel>

        <Panel className="flex min-h-[620px] flex-col p-0">
          <div className="flex items-center justify-between border-b px-5 py-4">
            <div className="flex items-center gap-3">
              <span className="rounded-full bg-secondary p-2 text-primary">
                <Sparkles className="h-5 w-5" />
              </span>
              <div>
                <h2 className="font-semibold">EcoBot</h2>
                <p className="text-xs text-muted-foreground">
                  Personal carbon-footprint coach
                </p>
              </div>
            </div>
            <Button variant="outline" size="sm" onClick={clearChat}>
              <Trash2 className="mr-2 h-4 w-4" />
              Clear chat
            </Button>
          </div>
          <div className="flex-1 space-y-4 overflow-y-auto p-4 sm:p-5">
            {active?.messages.length ? (
              active.messages.map((message) => (
                <ChatBubble key={message.id} message={message} />
              ))
            ) : (
              <div className="flex h-full min-h-60 flex-col items-center justify-center text-center">
                <Sparkles className="mb-3 h-10 w-10 text-primary" />
                <h3 className="font-display text-xl font-bold">
                  Ask EcoBot about your footprint
                </h3>
                <p className="mt-2 max-w-md text-sm text-muted-foreground">
                  Replies use your saved category totals, monthly trend, goal,
                  and facility reports when available.
                </p>
              </div>
            )}
            {pending && (
              <div className="flex items-center gap-2 text-sm text-muted-foreground">
                <span className="h-2 w-2 animate-pulse rounded-full bg-primary" />
                EcoBot is thinking…
              </div>
            )}
            <div ref={bottomRef} />
          </div>
          {!active?.messages.length && (
            <div className="flex flex-wrap gap-2 px-4 pb-3">
              {suggestions.map((suggestion) => (
                <button
                  key={suggestion}
                  className="rounded-full border px-3 py-1.5 text-xs hover:bg-secondary"
                  onClick={() => void send(suggestion)}
                >
                  {suggestion}
                </button>
              ))}
            </div>
          )}
          <form
            onSubmit={submit}
            className="flex items-center gap-2 border-t p-3 sm:p-4"
          >
            <Button
              type="button"
              size="icon"
              variant="ghost"
              aria-label="Voice input"
              onClick={voiceInput}
            >
              <Mic className="h-4 w-4" />
            </Button>
            <Input
              value={input}
              onChange={(event) => setInput(event.target.value)}
              maxLength={4000}
              placeholder="Ask about your carbon footprint…"
              disabled={pending}
            />
            <Button
              type="submit"
              size="icon"
              aria-label="Send message"
              disabled={pending || !input.trim()}
            >
              <Send className="h-4 w-4" />
            </Button>
          </form>
        </Panel>

        <div className="space-y-4">
          <Panel title="Top recommendations">
            <ul className="space-y-3">
              {recommendations.map((recommendation, index) => (
                <li key={recommendation} className="flex gap-2 text-sm">
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-secondary text-xs font-bold text-primary">
                    {index + 1}
                  </span>
                  <span>{recommendation}</span>
                </li>
              ))}
            </ul>
          </Panel>
          <Panel title="Potential monthly savings">
            <p className="font-display text-3xl font-bold text-primary">
              {potentialSavings} kg
            </p>
            <p className="text-xs text-muted-foreground">
              Illustrative 10% reduction in your largest recorded category, not
              a guaranteed saving.
            </p>
            <div className="mt-3 h-2 rounded-full bg-muted">
              <div
                className="h-2 rounded-full bg-primary"
                style={{ width: `${Math.min(100, potentialSavings)}%` }}
              />
            </div>
          </Panel>
          <Panel title="Action plan">
            <div className="space-y-3">
              {planItems.map((item, index) => (
                <label key={item} className="flex cursor-pointer gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={checked[index] ?? false}
                    onChange={(event) =>
                      setChecked((items) =>
                        items.map((value, itemIndex) =>
                          itemIndex === index ? event.target.checked : value,
                        ),
                      )
                    }
                  />
                  <span>{item}</span>
                </label>
              ))}
            </div>
            <p className="mt-3 text-xs text-muted-foreground">
              The checklist stays in this conversation. The button below sets a
              5% lower monthly target in Goals.
            </p>
            <Button
              className="mt-3 w-full"
              variant="outline"
              onClick={() => {
                const nextGoal = +(goal * 0.95).toFixed(1);
                void setMonthlyGoal(nextGoal)
                  .then(() =>
                    toast.success(
                      `Monthly target updated to ${nextGoal} kg CO₂e.`,
                    ),
                  )
                  .catch((error: unknown) =>
                    toast.error(
                      error instanceof Error
                        ? `Unable to save goal: ${error.message}`
                        : "Unable to save goal.",
                    ),
                  );
              }}
            >
              Save a 5% reduction goal
            </Button>
          </Panel>
          <Panel className="bg-secondary/50">
            <p className="text-xs font-semibold uppercase tracking-wide text-primary">
              Eco tip of the day
            </p>
            <p className="mt-2 text-sm">
              Use daylight where possible and switch off appliances at the
              socket when idle. Your logged data helps EcoBot make this more
              specific.
            </p>
          </Panel>
        </div>
      </div>
    </AppShell>
  );
}

function createConversation(): AssistantConversation {
  return {
    id: crypto.randomUUID(),
    title: "New conversation",
    messages: [],
    updatedAt: new Date().toISOString(),
  };
}

export function ChatBubble({ message }: { message: AssistantMessage }) {
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(message.text);
      toast.success("Reply copied.");
    } catch (error) {
      toast.error(
        error instanceof Error
          ? `Unable to copy reply: ${error.message}`
          : "Unable to copy reply.",
      );
    }
  };

  return (
    <div
      className={`flex gap-2 ${message.role === "user" ? "justify-end" : "justify-start"}`}
    >
      {message.role === "assistant" && (
        <span className="mt-1 h-fit rounded-full bg-secondary p-2 text-primary">
          <Bot className="h-4 w-4" />
        </span>
      )}
      <div
        className={`max-w-[85%] rounded-2xl px-4 py-3 text-sm leading-relaxed ${message.role === "user" ? "bg-primary text-primary-foreground" : "border bg-muted/40"}`}
      >
        <MarkdownMessage text={message.text} />
        {message.role === "assistant" && (
          <button
            className="mt-2 text-xs opacity-70 hover:opacity-100"
            onClick={() => void copy()}
          >
            <Copy className="mr-1 inline h-3 w-3" />
            Copy
          </button>
        )}
      </div>
    </div>
  );
}

function MarkdownMessage({ text }: { text: string }) {
  return (
    <div className="space-y-1">
      {text.split(/\r?\n/).map((line, index) => {
        const heading = /^(#{1,3})\s+(.+)$/.exec(line);
        const bullet = /^\s*[-*]\s+(.+)$/.exec(line);
        if (heading) {
          return (
            <p key={index} className="font-semibold">
              <InlineMarkdown text={heading[2] ?? ""} />
            </p>
          );
        }
        if (bullet) {
          return (
            <p key={index} className="pl-2">
              <span className="mr-2 text-primary">•</span>
              <InlineMarkdown text={bullet[1] ?? ""} />
            </p>
          );
        }
        if (!line.trim()) return <div key={index} className="h-1" />;
        return (
          <p key={index}>
            <InlineMarkdown text={line} />
          </p>
        );
      })}
    </div>
  );
}

function InlineMarkdown({ text }: { text: string }) {
  return (
    <>
      {text.split(/(\*\*[^*]+\*\*|`[^`]+`)/g).map((part, index) => {
        if (part.startsWith("**") && part.endsWith("**")) {
          return <strong key={index}>{part.slice(2, -2)}</strong>;
        }
        if (part.startsWith("`") && part.endsWith("`")) {
          return (
            <code key={index} className="rounded bg-muted px-1">
              {part.slice(1, -1)}
            </code>
          );
        }
        return part;
      })}
    </>
  );
}
