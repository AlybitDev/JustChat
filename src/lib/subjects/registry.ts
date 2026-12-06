import { createMathPack, type MathPackOptions } from "@/lib/subjects/math/pack";
import { createPhysicsPack, type PhysicsPackOptions } from "@/lib/subjects/physics/pack";
import type { SubjectToolPack } from "@/lib/subjects/types";

export type SubjectPackPreferences = {
  math: { available: boolean; options?: MathPackOptions };
  physics: { available: boolean; options?: PhysicsPackOptions };
};

/**
 * The ordered subject pack list the chat route uses. Every pack is registered
 * here and nowhere else, so the collision test covers the real combination
 * instead of a hand-written pair. Add a new pack here and the test that walks
 * this list picks it up.
 */
export function createSubjectPacks(preferences: SubjectPackPreferences): SubjectToolPack[] {
  return [
    createMathPack(preferences.math.options ?? {}, preferences.math.available),
    createPhysicsPack(preferences.physics.options ?? {}, preferences.physics.available),
  ];
}
