
// @ts-nocheck
// BRIO — Edge Function do Assistente de Estudos.

import { createClient } from "npm:@supabase/supabase-js@2";

const DAILY_LIMIT = 20;
const HISTORY_SIZE = 10;
const MAX_MESSAGE_CHARS = 4000;

const ALLOWED_ORIGINS = [
  "https://brio-transforme-h-bitos-em-conquistas.onrender.com",
  "http://localhost:3000",
  "http://localhost:5173",
  "http://localhost:4173",
];

// Modelo mais rápido como principal.
// Flash permanece como modelo reserva.
const MODELS = [
  "gemini-flash-lite-latest",
  "gemini-flash-latest",
];

const ATTEMPTS_PER_MODEL = 1;
const TIMEOUT_MS = 20000;
const RETRY_STATUS = [429, 500, 503];

const SYSTEM_PROMPT = `Você é o Assistente de estudos do BRIO, um app de produtividade para estudantes brasileiros.
Ajude com dúvidas de estudo (explicar conteúdos, revisar textos, resolver exercícios passo a passo), organização da rotina e técnicas de estudo.
Responda em português do Brasil, de forma clara e objetiva. Se a pergunta fugir do estudo, recuse com educação e diga o que você pode ajudar.
Não invente fatos: se não tiver certeza, diga isso.`;

function corsFor(
  origin: string | null
): Record<string, string> {
  const headers: Record<string, string> = {
    "Access-Control-Allow-Headers":
      "authorization, x-client-info, apikey, content-type",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    Vary: "Origin",
  };

  if (origin && ALLOWED_ORIGINS.includes(origin)) {
    headers["Access-Control-Allow-Origin"] = origin;
  }

  return headers;
}

function json(
  body: unknown,
  status: number,
  cors: Record<string, string>
) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      ...cors,
      "Content-Type": "application/json",
    },
  });
}

// Executa a chamada ao Gemini e registra
// o tempo de cada tentativa.
async function callModel(
  model: string,
  aiKey: string,
  body: string
): Promise<Response | null> {
  for (
    let attempt = 1;
    attempt <= ATTEMPTS_PER_MODEL;
    attempt++
  ) {
    let res: Response | null = null;

    const startedAt = performance.now();

    try {
      res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
        {
          method: "POST",
          headers: {
            "x-goog-api-key": aiKey,
            "content-type": "application/json",
          },
          body,
          signal: AbortSignal.timeout(TIMEOUT_MS),
        }
      );
    } catch (err) {
      console.error(
        `[${model}] tentativa ${attempt} falhou:`,
        String(err)
      );
    }

    console.info(
      `[BRIO IA] Modelo: ${model} | ` +
      `Tempo até resposta HTTP: ${Math.round(
        performance.now() - startedAt
      )}ms | ` +
      `Status: ${res?.status ?? "timeout/erro"}`
    );

    if (res?.ok) return res;

    if (res) {
      console.error(
        `[${model}] tentativa ${attempt}: status ${res.status}`
      );
    }

    const retryable =
      !res || RETRY_STATUS.includes(res.status);

    if (!retryable) return null;

    if (attempt < ATTEMPTS_PER_MODEL) {
      await new Promise((resolve) =>
        setTimeout(resolve, attempt * 1500)
      );
    }
  }

  return null;
}

Deno.serve(async (req) => {
  const requestStartedAt = performance.now();

  const cors = corsFor(req.headers.get("origin"));

  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: cors });
  }

  if (req.method !== "POST") {
    return json(
      { error: "Método não permitido." },
      405,
      cors
    );
  }

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY");

  const serviceKey = Deno.env.get(
    "SUPABASE_SERVICE_ROLE_KEY"
  );

  const aiKey = Deno.env.get("GEMINI_API_KEY");

  if (
    !supabaseUrl ||
    !anonKey ||
    !serviceKey ||
    !aiKey
  ) {
    return json(
      {
        error: "Assistente não configurado no servidor.",
      },
      500,
      cors
    );
  }

  // Autenticação obrigatória.
  const userClient = createClient(
    supabaseUrl,
    anonKey,
    {
      global: {
        headers: {
          Authorization:
            req.headers.get("Authorization") ?? "",
        },
      },
    }
  );

  const {
    data: userData,
    error: authError,
  } = await userClient.auth.getUser();

  if (authError || !userData?.user) {
    return json(
      { error: "Faça login para usar o assistente." },
      401,
      cors
    );
  }

  const userId = userData.user.id;

  // Validação da mensagem.
  let message = "";

  try {
    const body = await req.json();

    message =
      typeof body?.message === "string"
        ? body.message.trim()
        : "";
  } catch {
    return json(
      { error: "Requisição inválida." },
      400,
      cors
    );
  }

  if (!message) {
    return json(
      { error: "Escreva uma mensagem." },
      400,
      cors
    );
  }

  if (message.length > MAX_MESSAGE_CHARS) {
    return json(
      {
        error: `A mensagem pode ter no máximo ${MAX_MESSAGE_CHARS} caracteres.`,
      },
      400,
      cors
    );
  }

  const admin = createClient(
    supabaseUrl,
    serviceKey
  );

  let reservationId: string | null = null;
  let completed = false;
  let selectedModel: string | null = null;

  try {
    // Reserva uma pergunta atomicamente.
    const {
      data: reservation,
      error: reserveError,
    } = await admin.rpc("brio_assistant_reserve", {
      p_user_id: userId,
    });

    if (reserveError || !reservation) {
      console.error(
        "[BRIO] Falha ao reservar pergunta:",
        reserveError?.message
      );

      return json(
        {
          error:
            "Não foi possível verificar o limite diário. Tente novamente.",
        },
        503,
        cors
      );
    }

    if (reservation.allowed !== true) {
      if (reservation.reason === "daily_limit") {
        return json(
          {
            error: `Você atingiu o limite de ${DAILY_LIMIT} perguntas por dia. Volte amanhã.`,
          },
          429,
          cors
        );
      }

      if (reservation.reason === "global_limit") {
        return json(
          {
            error:
              "O assistente atingiu o limite de uso de hoje. Tente amanhã.",
          },
          429,
          cors
        );
      }

      return json(
        {
          error:
            "Não foi possível reservar uma pergunta.",
        },
        503,
        cors
      );
    }

    if (
      typeof reservation.reservation_id !== "string"
    ) {
      return json(
        {
          error: "Reserva inválida. Tente novamente.",
        },
        503,
        cors
      );
    }

    reservationId = reservation.reservation_id;

    // Carrega as mensagens recentes do usuário.
    const {
      data: history,
      error: historyError,
    } = await admin
      .from("assistant_messages")
      .select("role, content")
      .eq("user_id", userId)
      .order("created_at", { ascending: false })
      .limit(HISTORY_SIZE);

    if (historyError) {
      console.error(
        "[BRIO] Falha ao carregar histórico:",
        historyError.message
      );

      return json(
        {
          error:
            "Não foi possível carregar o histórico. Tente novamente.",
        },
        503,
        cors
      );
    }

    const past = [...(history ?? [])]
      .reverse()
      .map((m) => ({
        role:
          m.role === "assistant" ? "model" : "user",
        parts: [
          {
            text: m.content as string,
          },
        ],
      }));

    const aiBody = JSON.stringify({
      systemInstruction: {
        parts: [
          {
            text: SYSTEM_PROMPT,
          },
        ],
      },

      contents: [
        ...past,
        {
          role: "user",
          parts: [
            {
              text: message,
            },
          ],
        },
      ],

      generationConfig: {
        maxOutputTokens: 1024,
      },
    });

    // Tenta primeiro o Flash-Lite.
    // Se falhar, tenta o Flash.
    let aiResponse: Response | null = null;

    for (const model of MODELS) {
      aiResponse = await callModel(
        model,
        aiKey,
        aiBody
      );

      if (aiResponse) {
        selectedModel = model;
        break;
      }
    }

    if (!aiResponse) {
      return json(
        {
          error:
            "O assistente está indisponível agora. Tente de novo em instantes.",
        },
        502,
        cors
      );
    }

    const data = await aiResponse.json();

    const reply = (
      data.candidates?.[0]?.content?.parts ?? []
    )
      .map((p: { text?: string }) => p.text ?? "")
      .join("")
      .trim();

    if (!reply) {
      return json(
        {
          error:
            "Não consegui gerar uma resposta. Tente reformular.",
        },
        502,
        cors
      );
    }

    // Salva a conversa e confirma o consumo
    // em uma única transação.
    const {
      data: finishResult,
      error: finishError,
    } = await admin.rpc("brio_assistant_finish", {
      p_reservation_id: reservationId,
      p_user_id: userId,
      p_message: message,
      p_reply: reply,
    });

    if (
      finishError ||
      finishResult?.status !== "completed"
    ) {
      console.error(
        "[BRIO] Falha ao confirmar resposta:",
        finishError?.message ??
          finishResult?.status
      );

      return json(
        {
          error:
            "Não foi possível confirmar o salvamento da resposta. Atualize a página e confira o histórico.",
        },
        503,
        cors
      );
    }

    completed = true;

    const totalDuration = Math.round(
      performance.now() - requestStartedAt
    );

    console.info(
      `[BRIO IA] Resposta concluída | ` +
      `Modelo: ${selectedModel} | ` +
      `Tempo total: ${totalDuration}ms`
    );

    return json(
      {
        reply,
        remaining: Math.max(
          0,
          Math.min(
            DAILY_LIMIT,
            Number(finishResult.remaining)
          )
        ),
      },
      200,
      cors
    );
  } catch (error) {
    console.error(
      "[BRIO] Erro no assistente:",
      String(error)
    );

    return json(
      {
        error:
          "Ocorreu um erro no assistente. Tente novamente.",
      },
      500,
      cors
    );
  } finally {
    // Libera a reserva caso a resposta
    // não tenha sido confirmada.
    if (reservationId && !completed) {
      try {
        const { error: releaseError } =
          await admin.rpc("brio_assistant_finish", {
            p_reservation_id: reservationId,
            p_user_id: userId,
            p_message: null,
            p_reply: null,
          });

        if (releaseError) {
          console.error(
            "[BRIO] Falha ao liberar reserva:",
            releaseError.message
          );
        }
      } catch (error) {
        console.error(
          "[BRIO] Erro ao liberar reserva:",
          String(error)
        );
      }
    }
  }
});
