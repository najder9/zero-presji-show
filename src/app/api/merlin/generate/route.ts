import OpenAI from "openai";
import { NextResponse } from "next/server";
import { parseMerlinGeneratedCard } from "@/lib/content/merlin-card";
import { createClient } from "@/lib/supabase/server";

export const runtime = "nodejs";
export const maxDuration = 45;

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const CARD_SCHEMA = {
  type: "object",
  additionalProperties: false,
  properties: {
    character_name: {
      type: "string",
      description: "Znana polskiej publiczności osoba lub postać fikcyjna. Zwięzła, jednoznaczna nazwa."
    },
    category: {
      type: "string",
      enum: ["real_person", "fictional_character"]
    },
    aliases: {
      type: "array",
      items: { type: "string" },
      description: "Od 0 do 6 powszechnie używanych pseudonimów, nazw alternatywnych lub skrótów tej samej postaci."
    },
    forbidden_words: {
      type: "array",
      items: { type: "string" },
      description: "Dokładnie trzy różne, krótkie słowa lub zwroty, których opisujący nie może użyć."
    }
  },
  required: ["character_name", "category", "aliases", "forbidden_words"]
} as const;

type GenerationContext = {
  ok: boolean;
  used_names?: string[];
  generated_count?: number;
};

function errorResponse(message: string, status: number) {
  return NextResponse.json({ ok: false, error: message }, { status });
}

export async function POST(request: Request) {
  let payload: unknown;
  try {
    payload = await request.json();
  } catch {
    return errorResponse("Nieprawidłowe dane żądania.", 400);
  }

  if (!payload || typeof payload !== "object") {
    return errorResponse("Nieprawidłowe dane żądania.", 400);
  }

  const body = payload as Record<string, unknown>;
  const roomId = body.roomId;
  const playerId = body.playerId;
  const turnId = body.turnId;

  if (
    typeof roomId !== "string" ||
    typeof playerId !== "string" ||
    typeof turnId !== "string" ||
    !UUID_PATTERN.test(roomId) ||
    !UUID_PATTERN.test(playerId) ||
    !UUID_PATTERN.test(turnId)
  ) {
    return errorResponse("Nieprawidłowy pokój lub uczestnik.", 400);
  }

  if (!process.env.OPENAI_API_KEY) {
    return errorResponse(
      "Generator AI nie jest skonfigurowany. Dodaj OPENAI_API_KEY po stronie serwera.",
      503
    );
  }

  try {
    const supabase = await createClient();
    const { data: authData, error: authError } = await supabase.auth.getUser();

    if (authError || !authData.user) {
      return errorResponse("Sesja prowadzącego wygasła. Odśwież stronę i spróbuj ponownie.", 401);
    }

    const { data: contextData, error: contextError } = await supabase.rpc(
      "begin_merlin_ai_turn_generation",
      { p_room_id: roomId, p_turn_id: turnId, p_player_id: playerId }
    );

    if (contextError) {
      if (contextError.message.includes("HOST_ONLY")) {
        return errorResponse("Tylko prowadzący może generować karty.", 403);
      }
      if (contextError.message.includes("ROOM_NOT_RUNNING")) {
        return errorResponse("Rozpocznij show przed generowaniem kart.", 409);
      }
      if (contextError.message.includes("MERLIN_TURN_NOT_ACTIVE")) {
        return errorResponse("Ta tura nie przyjmuje już nowych kart.", 409);
      }
      if (contextError.message.includes("MERLIN_PLAYER_IS_NOT_DESCRIBER")) {
        return errorResponse("Karta może trafić tylko do wybranego opisującego.", 403);
      }
      if (contextError.message.includes("MERLIN_CARD_ALREADY_ACTIVE")) {
        return errorResponse("Najpierw rozlicz obecną kartę.", 409);
      }
      if (contextError.message.includes("TIMER_EXPIRED")) {
        return errorResponse("Czas tej tury już minął.", 409);
      }
      if (contextError.message.includes("MERLIN_AI_RATE_LIMIT")) {
        return errorResponse("Za dużo losowań w krótkim czasie. Daj modelowi chwilę odpocząć.", 429);
      }
      throw contextError;
    }

    const context = contextData as GenerationContext;
    let usedNames = Array.isArray(context.used_names)
      ? context.used_names.filter((name): name is string => typeof name === "string")
      : [];

    const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });
    const model = process.env.OPENAI_MODEL?.trim() || "gpt-6.3-astra";

    for (let attempt = 0; attempt < 4; attempt += 1) {
      const response = await openai.responses.create({
        model,
        store: false,
        max_output_tokens: 350,
        instructions: [
          "Jesteś autorem oryginalnych kart do polskiej gry towarzyskiej w zgadywanie postaci.",
          "Wygeneruj jedną nową, powszechnie rozpoznawalną postać: prawdziwą osobę albo postać fikcyjną.",
          "Nie twórz postaci prywatnych, przypadkowych ani zmyślonych. Wybieraj osoby i bohaterów znanych z kultury, sportu, historii, filmu, muzyki, telewizji, literatury lub gier.",
          "Zwróć dokładną polską nazwę postaci, do sześciu rzeczywistych aliasów oraz dokładnie trzy różne zakazane słowa lub krótkie zwroty.",
          "Zakazane słowa mają utrudniać opis, ale nie powinny być samą nazwą postaci ani jej prostą odmianą.",
          "Wszystkie wartości tekstowe zwróć po polsku, o ile nazwa własna nie wymaga innej pisowni.",
          "Nie używaj postaci z listy wykorzystanych już nazw ani ich aliasów. Nie próbuj obchodzić zakazu przez zmianę pisowni, pseudonim, tłumaczenie lub skrót.",
          "Zwróć wyłącznie dane zgodne ze schematem. Nie dodawaj komentarzy."
        ].join(" "),
        input: JSON.stringify({
          task: "Wygeneruj nową kartę Merlin, Monro.",
          alreadyUsedCharactersAndAliases: usedNames,
          avoidNearDuplicates: true
        }),
        text: {
          format: {
            type: "json_schema",
            name: "merlin_monro_card",
            strict: true,
            schema: CARD_SCHEMA
          }
        }
      });

      if (!response.output_text) {
        throw new Error("EMPTY_MODEL_RESPONSE");
      }

      let card: ReturnType<typeof parseMerlinGeneratedCard>;
      try {
        card = parseMerlinGeneratedCard(JSON.parse(response.output_text) as unknown);
      } catch {
        throw new Error("INVALID_MODEL_CARD");
      }

      const { data: savedData, error: saveError } = await supabase.rpc(
        "save_merlin_ai_turn_card",
        {
          p_room_id: roomId,
          p_turn_id: turnId,
          p_player_id: playerId,
          p_character_name: card.characterName,
          p_category: card.category,
          p_aliases: card.aliases,
          p_forbidden_words: card.forbiddenWords
        }
      );

      if (!saveError) {
        const saved = savedData as {
          ok: true;
          recipient_nickname: string;
          generated_count: number;
        };

        return NextResponse.json({
          ok: true,
          recipient_nickname: saved.recipient_nickname,
          generated_count: saved.generated_count
        });
      }

      if (saveError.message.includes("MERLIN_DUPLICATE_CHARACTER")) {
        usedNames = [...usedNames, card.characterName, ...card.aliases];
        continue;
      }

      if (saveError.message.includes("HOST_ONLY")) {
        return errorResponse("Tylko prowadzący może zapisywać wygenerowane karty.", 403);
      }
      if (saveError.message.includes("PLAYER_NOT_IN_ROOM")) {
        return errorResponse("Wybrany gracz nie należy już do tego pokoju.", 409);
      }
      if (saveError.message.includes("MERLIN_TURN_NOT_ACTIVE")) {
        return errorResponse("Tura została wstrzymana lub zakończona.", 409);
      }
      if (saveError.message.includes("MERLIN_CARD_ALREADY_ACTIVE")) {
        return errorResponse("Ktoś zdążył już wygenerować kartę dla tej tury.", 409);
      }
      if (saveError.message.includes("MERLIN_PLAYER_IS_NOT_DESCRIBER")) {
        return errorResponse("To nie jest wybrany opisujący.", 403);
      }
      if (saveError.message.includes("TIMER_EXPIRED")) {
        return errorResponse("Czas tej tury już minął.", 409);
      }
      if (saveError.message.includes("ROOM_NOT_RUNNING")) {
        return errorResponse("Show zostało wstrzymane lub zakończone.", 409);
      }
      throw saveError;
    }

    return errorResponse(
      "Model kilka razy zaproponował wykorzystaną postać. Kliknij ponownie, aby spróbować z inną.",
      503
    );
  } catch (error) {
    console.error("Merlin AI generation failed", error);
    return errorResponse(
      "Nie udało się wygenerować karty. Sprawdź konfigurację OpenAI i spróbuj ponownie.",
      502
    );
  }
}
