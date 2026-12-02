
import { supabase } from "@/lib/supabaseClient";
import type { Task } from "@/context/AppContext";

export type TaskOperation =
  | {
      type: "upsert";
      task: Task;
      expectedRevision: number;
    }
  | {
      type: "delete";
      taskId: string;
      expectedRevision: number;
    };

type ApplyResult = {
  status: "applied" | "conflict";
  revision?: number;
  reason?: string;
  server_revision?: number;
};

const running = new Map<string, Promise<boolean>>();

const storageKey = (userId: string) =>
  `brio_task_queue_v1_${userId}`;

const conflictKey = (userId: string) =>
  `brio_task_conflicts_v1_${userId}`;

const taskIdOf = (op: TaskOperation) =>
  op.type === "upsert" ? op.task.id : op.taskId;

export interface TaskConflict {
  taskId: string;
  reason: string;
  serverRevision?: number;
}

export function readTaskConflicts(
  userId: string
): TaskConflict[] {
  const raw = localStorage.getItem(conflictKey(userId));

  if (!raw) return [];

  const value: unknown = JSON.parse(raw);

  if (!Array.isArray(value)) {
    throw new Error(
      "BRIO: registro de conflitos inválido; não foi apagado"
    );
  }

  return value as TaskConflict[];
}

function writeTaskConflicts(
  userId: string,
  conflicts: TaskConflict[]
) {
  localStorage.setItem(
    conflictKey(userId),
    JSON.stringify(conflicts)
  );

  window.dispatchEvent(
    new CustomEvent("brio:conflicts-changed", {
      detail: { userId },
    })
  );
}

function recordConflict(
  userId: string,
  taskId: string,
  reason: string,
  serverRevision?: number
) {
  const others = readTaskConflicts(userId).filter(
    (conflict) => conflict.taskId !== taskId
  );

  writeTaskConflicts(userId, [
    ...others,
    {
      taskId,
      reason,
      serverRevision,
    },
  ]);
}

function clearConflict(userId: string, taskId: string) {
  const remaining = readTaskConflicts(userId).filter(
    (conflict) => conflict.taskId !== taskId
  );

  writeTaskConflicts(userId, remaining);
}

export function getPendingTaskOperation(
  userId: string,
  taskId: string
): TaskOperation | undefined {
  return readTaskQueue(userId).find(
    (operation) => taskIdOf(operation) === taskId
  );
}

export async function resolveTaskConflict(
  userId: string,
  taskId: string,
  choice: "server" | "local"
) {
  const before = getPendingTaskOperation(userId, taskId);

  if (!before) {
    throw new Error("Alteração local não encontrada.");
  }

  if (running.has(userId)) {
    throw new Error(
      "Sincronização em andamento; tente novamente."
    );
  }

  const { data: server, error } = await supabase
    .from("tasks")
    .select("id,revision")
    .eq("id", taskId)
    .eq("user_id", userId)
    .maybeSingle();

  if (error) throw error;

  const current = getPendingTaskOperation(userId, taskId);

  if (JSON.stringify(current) !== JSON.stringify(before)) {
    throw new Error(
      "A tarefa mudou durante a resolução. Revise antes de continuar."
    );
  }

  const queue = readTaskQueue(userId);

  if (
    choice === "server" ||
    (!server && before.type === "delete")
  ) {
    writeQueue(
      userId,
      queue.filter((op) => taskIdOf(op) !== taskId)
    );

    clearConflict(userId, taskId);
    return;
  }

  const revision = server ? Number(server.revision) : 0;

  if (!Number.isInteger(revision) || revision < 0) {
    throw new Error("Versão do servidor inválida.");
  }

  writeQueue(
    userId,
    queue.map((op) =>
      taskIdOf(op) === taskId
        ? { ...op, expectedRevision: revision }
        : op
    )
  );

  clearConflict(userId, taskId);

  const success = await flushTaskQueue(userId);

  if (!success) {
    throw new Error(
      "A alteração continua pendente; verifique a conexão ou novo conflito."
    );
  }
}

export function readTaskQueue(
  userId: string
): TaskOperation[] {
  const raw = localStorage.getItem(storageKey(userId));

  if (!raw) return [];

  const parsed: unknown = JSON.parse(raw);

  if (
    !Array.isArray(parsed) ||
    !parsed.every(
      (op) =>
        op &&
        typeof op === "object" &&
        ((op.type === "delete" &&
          typeof op.taskId === "string") ||
          (op.type === "upsert" &&
            op.task &&
            typeof op.task.id === "string"))
    )
  ) {
    throw new Error(
      "BRIO: fila local inválida; dados preservados para recuperação"
    );
  }

  return parsed as TaskOperation[];
}

function writeQueue(
  userId: string,
  queue: TaskOperation[]
) {
  localStorage.setItem(
    storageKey(userId),
    JSON.stringify(queue)
  );
}

export function hasPendingTasks(
  userId: string
): boolean {
  return readTaskQueue(userId).length > 0;
}

export function enqueueTask(
  userId: string,
  operation: TaskOperation
) {
  const queue = readTaskQueue(userId);

  const previous = queue.find(
    (item) => taskIdOf(item) === taskIdOf(operation)
  );

  // Mantém a revisão original enquanto
  // as alterações ainda não foram confirmadas.
  if (previous) {
    operation.expectedRevision = previous.expectedRevision;
  }

  // Uma tarefa criada e excluída antes de chegar
  // ao servidor não precisa ser sincronizada.
  if (
    operation.type === "delete" &&
    previous?.type === "upsert" &&
    previous.expectedRevision === 0 &&
    !running.has(userId)
  ) {
    writeQueue(
      userId,
      queue.filter(
        (item) => taskIdOf(item) !== taskIdOf(operation)
      )
    );

    return;
  }

  writeQueue(userId, [
    ...queue.filter(
      (item) => taskIdOf(item) !== taskIdOf(operation)
    ),
    operation,
  ]);

  clearConflict(userId, taskIdOf(operation));
}

export function overlayPendingTasks(
  userId: string,
  serverTasks: Task[]
): Task[] {
  const map = new Map(
    serverTasks.map((task) => [task.id, task])
  );

  for (const operation of readTaskQueue(userId)) {
    if (operation.type === "delete") {
      map.delete(operation.taskId);
    } else {
      map.set(operation.task.id, operation.task);
    }
  }

  return [...map.values()];
}

// Normaliza datas e horários antes de enviar
// os dados das tarefas para o Supabase.

function payloadFor(task: Task) {
  const { revision: _revision, ...fields } = task;

  return {
    ...fields,

    due_date:
      fields.due_date?.trim() || null,

    due_time:
      fields.due_time?.trim() || null,

    due_timezone:
      fields.due_timezone?.trim() || null,

    email_reminder_minutes:
      fields.email_reminder_minutes ?? null,

    planned_date:
      fields.planned_date?.trim() || null,

    planned_time:
      fields.planned_time?.trim() || null,

    completed_at:
      fields.completed_at?.trim() || null,
  };
}


async function drainQueue(
  userId: string
): Promise<boolean> {
  // Cada conflito bloqueia somente sua própria tarefa nesta tentativa.
  const blocked = new Set<string>();

  while (navigator.onLine) {
    const queue = readTaskQueue(userId);
    const operation = queue.find((item) => !blocked.has(taskIdOf(item)));

    if (!operation) {
      return queue.length === 0;
    }

    // Não descarta operações antigas sem
    // uma revisão de origem conhecida.
    if (
      !Number.isInteger(operation.expectedRevision) ||
      operation.expectedRevision < 0
    ) {
      recordConflict(
        userId,
        taskIdOf(operation),
        "missing_revision"
      );

      console.error(
        "[BRIO] Operação antiga sem revisão conhecida:",
        {
          taskId: taskIdOf(operation),
          reason: "missing_revision",
          expectedRevision: operation.expectedRevision,
        }
      );

      blocked.add(taskIdOf(operation));
      continue;
    }

    const action =
      operation.type === "delete"
        ? "delete"
        : operation.expectedRevision === 0
          ? "create"
          : "update";

    const { data, error } = await supabase.rpc(
      "brio_apply_task_change",
      {
        p_action: action,
        p_task_id: taskIdOf(operation),
        p_expected_revision: operation.expectedRevision,
        p_payload:
          operation.type === "upsert"
            ? payloadFor(operation.task)
            : {},
      }
    );

    if (error) {
      console.error(
        "[BRIO] Falha na sincronização:",
        {
          action,
          taskId: taskIdOf(operation),
          code: error.code,
          message: error.message,
          details: error.details,
          hint: error.hint,
        }
      );

      return false;
    }

    const result = data as ApplyResult | null;

    if (
      result?.status !== "applied" ||
      !Number.isInteger(result.revision)
    ) {
      console.error(
        "[BRIO] Sincronização não confirmada:",
        {
          action,
          taskId: taskIdOf(operation),
          reason: result?.reason,
          serverRevision: result?.server_revision,
          expectedRevision: operation.expectedRevision,
        }
      );

      recordConflict(
        userId,
        taskIdOf(operation),
        result?.reason ?? "unknown_conflict",
        result?.server_revision
      );

      console.warn(
        "[BRIO] Conflito de tarefa; alteração local preservada."
      );

      // Conflitos explícitos não impedem o envio de outras tarefas.
      // Respostas inesperadas continuam interrompendo a tentativa.
      if (result?.status === "conflict") {
        blocked.add(taskIdOf(operation));
        continue;
      }
      return false;
    }

    const current = readTaskQueue(userId);

    const confirmed = current.find(
      (item) => taskIdOf(item) === taskIdOf(operation)
    );

    if (!confirmed) {
      // Outra sessão já retirou a operação; não remove nenhuma outra.
    } else if (JSON.stringify(confirmed) === JSON.stringify(operation)) {
      // A operação confirmada pode estar em qualquer posição da fila.
      writeQueue(userId, current.filter(
        (item) => taskIdOf(item) !== taskIdOf(operation)
      ));
    } else {
      // Uma alteração mais recente chegou
      // durante a requisição ao servidor.
      const next = current.map((item) =>
        taskIdOf(item) === taskIdOf(operation)
          ? {
              ...item,
              expectedRevision: result.revision!,
            }
          : item
      );

      writeQueue(userId, next);
    }

    clearConflict(userId, taskIdOf(operation));

    if (operation.type === "upsert") {
      window.dispatchEvent(
        new CustomEvent("brio:task-revision", {
          detail: {
            userId,
            taskId: operation.task.id,
            revision: result.revision,
          },
        })
      );
    }
  }

  return false;
}

export function flushTaskQueue(
  userId: string
): Promise<boolean> {
  const existing = running.get(userId);

  if (existing) {
    return existing;
  }

  if (!navigator.onLine) {
    return Promise.resolve(false);
  }

  const job = drainQueue(userId)
    .catch((error) => {
      console.error(
        "[BRIO] Erro ao processar fila; dados preservados:",
        error
      );

      return false;
    })
    .finally(() => {
      running.delete(userId);
    });

  running.set(userId, job);

  return job;
}
