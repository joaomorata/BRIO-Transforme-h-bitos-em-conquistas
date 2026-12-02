// @ts-nocheck
import { createClient } from "npm:@supabase/supabase-js@2";

Deno.serve(async (req) => {
  const json = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), {
      status,
      headers: {
        "Content-Type": "application/json",
      },
    });

  if (req.method !== "POST") {
    return json({
      error: "Método não permitido.",
    }, 405);
  }

  const token = Deno.env.get("BRIO_REMINDERS_TOKEN");

  if (
    !token ||
    req.headers.get("x-brio-reminders-token") !== token
  ) {
    return json({
      error: "Acesso não autorizado.",
    }, 401);
  }

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const serviceKey = Deno.env.get(
    "SUPABASE_SERVICE_ROLE_KEY"
  );

  const apiKey = Deno.env.get("RESEND_API_KEY");
  const fromEmail = Deno.env.get("RESEND_FROM_EMAIL");
  const testEmail = Deno.env.get("RESEND_TEST_EMAIL");

  if (
    !supabaseUrl ||
    !serviceKey ||
    !apiKey ||
    !fromEmail ||
    !testEmail
  ) {
    return json({
      error: "Secrets não configurados.",
    }, 500);
  }

  const admin = createClient(
    supabaseUrl,
    serviceKey
  );

  // Busca e reserva um lembrete elegível.
  const { data: job, error: claimError } =
    await admin.rpc("brio_claim_task_reminder", {
      p_test_email: testEmail,
    });

  if (claimError) {
    console.error(
      "[BRIO] Falha ao consultar lembretes:",
      claimError.message
    );

    return json({
      error: "Falha ao consultar lembretes.",
    }, 500);
  }

  if (!job) {
    return json({
      success: true,
      sent: 0,
      message: "Nenhum lembrete pendente para envio.",
    });
  }

  // Confere se a tarefa ainda está pendente
  // e se o prazo ainda não venceu.
  const { data: task, error: taskError } =
    await admin
      .from("tasks")
      .select(
        "status, due_date, due_time, due_timezone, email_reminder_minutes"
      )
      .eq("id", job.task_id)
      .maybeSingle();

  if (taskError) {
    return json({
      error: "Falha ao verificar a tarefa.",
    }, 500);
  }

  if (
    !task ||
    task.status !== "pending" ||
    !task.due_date ||
    !task.due_time ||
    !task.due_timezone ||
    task.email_reminder_minutes !== job.reminder_minutes ||
    Date.parse(job.due_at) <= Date.now()
  ) {
    return json({
      success: true,
      sent: 0,
      message: "Lembrete não está mais elegível.",
    });
  }

  // Confere se a data e o horário não mudaram.
  const currentDeadlineLabel =
    task.due_date.split("-").reverse().join("/") +
    " às " +
    task.due_time.slice(0, 5);

  if (currentDeadlineLabel !== job.deadline_label) {
    return json({
      success: true,
      sent: 0,
      message: "Prazo da tarefa foi alterado.",
    });
  }

  const escapeHtml = (value: string) =>
    value.replace(/[&<>"']/g, (char) =>
      ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;",
      })[char] ?? char
    );

  const title = escapeHtml(job.task_title);
  const deadline = escapeHtml(job.deadline_label);

  const html = `
    <div style="
      font-family:Arial,sans-serif;
      background:#f4f4f8;
      padding:28px 12px;
    ">
      <div style="
        max-width:520px;
        margin:auto;
        background:white;
        border-radius:18px;
        overflow:hidden;
        border:1px solid #e5e7eb;
      ">
        <div style="
          background:#7559e8;
          padding:28px;
          color:white;
          text-align:center;
        ">
          <h1 style="margin:0;">BRIO</h1>
          <p>Transforme hábitos em conquistas</p>
        </div>

        <div style="padding:28px;color:#202030;">
          <h2>Seu prazo está se aproximando!</h2>

          <p>
            Você possui uma tarefa pendente
            com prazo de entrega próximo.
          </p>

          <div style="
            background:#f2efff;
            border-left:4px solid #7559e8;
            padding:20px;
            border-radius:12px;
            margin:24px 0;
          ">
            <h3>${title}</h3>

            <p>
              <strong>Prazo de entrega:</strong>
              ${deadline}
            </p>
          </div>

          <div style="text-align:center;">
            <a
              href="https://brio-transforme-h-bitos-em-conquistas.onrender.com/tasks"
              style="
                background:#7559e8;
                color:white;
                padding:14px 24px;
                border-radius:10px;
                text-decoration:none;
                font-weight:bold;
                display:inline-block;
              "
            >
              Acessar minhas tarefas
            </a>
          </div>

          <p style="margin-top:24px;">
            Organize sua rotina e evolua no seu ritmo.
          </p>
        </div>

        <div style="
          background:#f9fafb;
          padding:20px;
          font-size:12px;
          text-align:center;
          color:#71717a;
        ">
          BRIO — Notificação automática de teste.
        </div>
      </div>
    </div>
  `;

  try {
    const response = await fetch(
      "https://api.resend.com/emails",
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${apiKey}`,
          "Content-Type": "application/json",
          "Idempotency-Key":
            `brio-task-reminder-${job.id}`,
        },

        body: JSON.stringify({
          from: fromEmail,
          to: [testEmail],
          subject: `BRIO | Lembrete: ${job.task_title}`,
          html,
          text:
            `Tarefa: ${job.task_title}\n` +
            `Prazo: ${job.deadline_label}\n` +
            "Seu prazo de entrega está se aproximando.",
        }),

        signal: AbortSignal.timeout(15000),
      }
    );

    if (!response.ok) {
      const retryable =
        response.status === 429 ||
        response.status >= 500;

      const { error } = await admin
        .from("task_email_reminders")
        .update({
          status:
            retryable && job.attempts < 3
              ? "pending"
              : "failed",

          last_error:
            `Resend HTTP ${response.status}`,
        })
        .eq("id", job.id)
        .eq("attempts", job.attempts);

      if (error) {
        console.error("[BRIO] Falha ao registrar erro.");
      }

      return json({
        success: false,
        sent: 0,
        resend_status: response.status,
      }, 502);
    }

    const result = await response.json();

    const { error: saveError } = await admin
      .from("task_email_reminders")
      .update({
        status: "sent",
        sent_at: new Date().toISOString(),
        resend_email_id: result.id,
        last_error: null,
      })
      .eq("id", job.id)
      .eq("attempts", job.attempts);

    if (saveError) {
      return json({
        success: false,
        message:
          "E-mail aceito, mas registro não confirmado.",
      }, 500);
    }

    console.info("[BRIO] Lembrete aceito pelo Resend.");

    return json({
      success: true,
      sent: 1,
      message: "Notificação aceita pelo Resend!",
    });

  } catch {
    await admin
      .from("task_email_reminders")
      .update({
        status:
          job.attempts >= 3
            ? "failed"
            : "pending",

        last_error: "Falha de comunicação.",
      })
      .eq("id", job.id)
      .eq("attempts", job.attempts);

    return json({
      success: false,
      error: "Falha de comunicação com o Resend.",
    }, 502);
  }
});
