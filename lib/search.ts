import OpenAI from "openai";
import { Prisma } from "@prisma/client";
import { prisma } from "./db";
import { redis } from "./redis";
import { CACHE_TTL } from "./constants";

let openai: OpenAI | null = null;

function getOpenAIClient(): OpenAI | null {
  if (!process.env.OPENAI_API_KEY) return null;
  openai ??= new OpenAI({ apiKey: process.env.OPENAI_API_KEY });
  return openai;
}

/**
 * 调用 OpenAI Embeddings API 生成 1536 维向量
 * 当 API Key 不可用时返回 null
 */
export async function generateEmbedding(
  text: string
): Promise<number[] | null> {
  const client = getOpenAIClient();
  if (!client) return null;

  try {
    const response = await client.embeddings.create({
      model: "text-embedding-ada-002",
      input: text,
    });
    return response.data[0].embedding;
  } catch {
    return null;
  }
}

interface SearchResult {
  id: string;
  name: string;
  description: string;
  downloads: number;
  ratingAvg: number;
  similarity?: number;
}

interface SearchResponse {
  results: SearchResult[];
  total: number;
  suggestions?: string[];
}

/**
 * 搜索 Skills：优先向量语义搜索，回退到关键词搜索
 */
export async function searchSkills(
  query: string,
  page: number = 1,
  limit: number = 20
): Promise<SearchResponse> {
  const cacheKey = `search:v2-public:${query}:${page}:${limit}`;

  // 尝试读取缓存
  try {
    const cached = await redis.get(cacheKey);
    if (cached) return JSON.parse(cached);
  } catch (err) {
    console.warn("[search] Redis 读取缓存失败:", err instanceof Error ? err.message : err);
  }

  const offset = (page - 1) * limit;
  let result: SearchResponse;

  // 尝试语义搜索
  const embedding = await generateEmbedding(query);

  if (embedding) {
    result = await vectorSearch(embedding, offset, limit);
  } else {
    result = await keywordSearch(query, offset, limit);
  }

  // 写入缓存
  try {
    await redis.set(cacheKey, JSON.stringify(result), "EX", CACHE_TTL.SEARCH);
  } catch (err) {
    console.warn("[search] Redis 写入缓存失败:", err instanceof Error ? err.message : err);
  }

  return result;
}

/** pgvector 向量相似度搜索 */
async function vectorSearch(
  embedding: number[],
  offset: number,
  limit: number
): Promise<SearchResponse> {
  const vectorStr = `[${embedding.join(",")}]`;

  const results = await prisma.$queryRaw<SearchResult[]>(
    Prisma.sql`SELECT id, name, description, downloads, "ratingAvg",
            1 - (embedding <=> ${vectorStr}::vector) AS similarity
     FROM "Skill"
     WHERE "isPublished" = true AND "visibility" = 'PUBLIC' AND embedding IS NOT NULL
     ORDER BY embedding <=> ${vectorStr}::vector
     LIMIT ${limit} OFFSET ${offset}`
  );

  const countResult = await prisma.$queryRaw<[{ count: bigint }]>(
    Prisma.sql`SELECT COUNT(*) as count FROM "Skill"
     WHERE "isPublished" = true AND "visibility" = 'PUBLIC' AND embedding IS NOT NULL`
  );

  return {
    results,
    total: Number(countResult[0].count),
  };
}

/** 关键词回退搜索（Prisma contains） */
async function keywordSearch(
  query: string,
  offset: number,
  limit: number
): Promise<SearchResponse> {
  const where = {
    isPublished: true,
    visibility: "PUBLIC" as const,
    OR: [
      { name: { contains: query, mode: "insensitive" as const } },
      { description: { contains: query, mode: "insensitive" as const } },
    ],
  };

  const [skills, total] = await Promise.all([
    prisma.skill.findMany({
      where,
      select: {
        id: true,
        name: true,
        description: true,
        downloads: true,
        ratingAvg: true,
      },
      orderBy: [{ downloads: "desc" }, { ratingAvg: "desc" }],
      skip: offset,
      take: limit,
    }),
    prisma.skill.count({ where }),
  ]);

  return { results: skills, total };
}
