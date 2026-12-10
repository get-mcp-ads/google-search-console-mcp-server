/**
 * google-search-console-mcp-server: an open-source MCP server for Google Search Console.
 * Copyright 2026 GetMCPAds. https://www.getmcpads.com
 * SPDX-License-Identifier: Apache-2.0
 */
// ============================================
// GSC COMPATIBILITY RULES
// Validation logic for GSC Search Analytics queries
// ============================================

import type { GSCDimensionKey, GSCScope, GSCSearchType } from "./types.js";

// ============================================
// CONSTANTS
// ============================================

/** Maximum dimensions per Search Analytics request */
export const MAX_DIMENSIONS = 5;

/** Maximum historical data (approximately 16 months) */
export const MAX_HISTORY_DAYS = 490;

/** Search types that do NOT support the 'query' dimension */
export const SEARCH_TYPES_WITHOUT_QUERY = new Set<GSCSearchType>([
  "discover",
  "googleNews",
]);

export const GENERATIVE_AI_SCOPE_SEARCH_TYPES = new Set<GSCSearchType>(["web", "discover"]);

export const GENERATIVE_AI_DATA_START_DATE = "2026-05-18";

export const GENERATIVE_AI_UNSUPPORTED_DIMENSIONS = new Set<string>(["query", "searchAppearance"]);

export const GENERATIVE_AI_UNAVAILABLE_METRICS = new Set<string>(["position", "ctrOpportunity"]);

/** High-cardinality dimension combinations that may produce very large result sets */
export const HIGH_CARDINALITY_COMBINATIONS = new Set<string>([
  "query+page",
]);

// ============================================
// VALIDATION
// ============================================

export interface GSCValidationResult {
  valid: boolean;
  errors: string[];
  warnings: string[];
}

/**
 * Validate a GSC query selection for compatibility
 */
export function validateGSCQuerySelection(
  dimensions: GSCDimensionKey[],
  searchType?: GSCSearchType,
  dateRange?: { startDate: string; endDate: string },
  scope?: GSCScope,
  filterDimensions: string[] = [],
): GSCValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];

  // 1. Max 5 dimensions
  if (dimensions.length > MAX_DIMENSIONS) {
    errors.push(
      `GSC supports a maximum of ${MAX_DIMENSIONS} dimensions per request. You selected ${dimensions.length}.`
    );
  }

  // 2. 'query' dimension not available for discover/googleNews
  if (
    searchType &&
    SEARCH_TYPES_WITHOUT_QUERY.has(searchType) &&
    dimensions.includes("query")
  ) {
    errors.push(
      `The 'query' dimension is not available for '${searchType}' search type. Discover and Google News do not expose search queries.`
    );
  }

  // 3. searchAppearance may inflate results
  if (dimensions.includes("searchAppearance")) {
    warnings.push(
      "The 'searchAppearance' dimension can inflate results: a single page URL may appear multiple times with different search features (e.g., AMP, review snippet). Totals may exceed what you see without this dimension."
    );
  }

  // 4. High-cardinality warning for query + page
  if (dimensions.includes("query") && dimensions.includes("page")) {
    warnings.push(
      "Combining 'query' and 'page' dimensions produces high-cardinality results (each unique query-page pair is a row). Consider using a limit or filtering to keep results manageable."
    );
  }

  // 5. Date range validation (max ~16 months)
  if (dateRange) {
    const start = new Date(dateRange.startDate);
    const end = new Date(dateRange.endDate);
    const daysDiff = Math.ceil((end.getTime() - start.getTime()) / (1000 * 60 * 60 * 24));

    if (daysDiff > MAX_HISTORY_DAYS) {
      errors.push(
        `GSC data is available for a maximum of ~16 months. Your date range spans ${daysDiff} days (max ${MAX_HISTORY_DAYS}).`
      );
    }

    if (start > end) {
      errors.push("Start date must be before end date.");
    }
  }

  // 6. No time dimension warning
  if (!dimensions.includes("date") && !dimensions.includes("hour")) {
    if (dimensions.length > 0) {
      // Only warn if there are other dimensions (aggregated totals are fine)
      warnings.push(
        "No 'date' dimension selected. Results will be aggregated over the entire date range."
      );
    }
  }

  if (scope === "generativeAi") {
    const resolvedType = searchType ?? "web";
    if (!GENERATIVE_AI_SCOPE_SEARCH_TYPES.has(resolvedType)) {
      errors.push(
        `scope 'generativeAi' is only available for the 'web' and 'discover' search types, not '${resolvedType}'.`
      );
    }
    const unsupportedDimensions = dimensions.filter((dimension) => GENERATIVE_AI_UNSUPPORTED_DIMENSIONS.has(dimension));
    if (unsupportedDimensions.length > 0) {
      errors.push(
        `scope 'generativeAi' does not support the ${unsupportedDimensions.join(", ")} dimension. Use date, page, country or device.`
      );
    }
    const unsupportedFilters = [...new Set(filterDimensions.filter((dimension) => GENERATIVE_AI_UNSUPPORTED_DIMENSIONS.has(dimension)))];
    if (unsupportedFilters.length > 0) {
      errors.push(
        `scope 'generativeAi' does not support filters on ${unsupportedFilters.join(", ")}. Filter on page, country or device.`
      );
    }
    if (dateRange && dateRange.endDate < GENERATIVE_AI_DATA_START_DATE) {
      errors.push(
        `Generative AI performance data starts on ${GENERATIVE_AI_DATA_START_DATE}. The requested range ends before that date.`
      );
    } else if (dateRange && dateRange.startDate < GENERATIVE_AI_DATA_START_DATE) {
      warnings.push(
        `Generative AI performance data starts on ${GENERATIVE_AI_DATA_START_DATE}. Days before that date return no rows, so compare periods that both start on or after it.`
      );
    }
    warnings.push(
      "scope 'generativeAi' covers Google's generative AI features as one total (AI Overviews and AI Mode on Search, generative AI features in Discover). The API does not break it down by feature and returns no average position for this scope."
    );
  }

  return {
    valid: errors.length === 0,
    errors,
    warnings,
  };
}
