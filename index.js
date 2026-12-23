/**
 * Host half of the conversation-cost bundle.
 *
 * Registers a price-independent Session projection that attributes every
 * provider-reported token bucket to its request route and DeepSeek peak /
 * off-peak tier. The Client half renders the estimate; it obtains descendant
 * Session costs through the existing Session projection Remote methods.
 */
import { createCostProjection } from './lib/pricing.mjs'

export const inject = ['sessionProjections']

/**
 * Register the projection on this plugin's Context fiber.
 * @param ctx - Host plugin context carrying sessionProjections.
 * @param config - optional plugin config (`prices`, `holidays`).
 * @returns registration completion.
 */
export async function apply(ctx, config) {
  const definition = createCostProjection(config)
  await ctx.sessionProjections.register(definition)
}
