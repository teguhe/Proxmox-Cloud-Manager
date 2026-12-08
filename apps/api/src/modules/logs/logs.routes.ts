import type { FastifyInstance } from 'fastify';
import { count, desc, eq } from 'drizzle-orm';
import { activityLogs, db } from '../../db/index.js';
import { authenticate, requireRole } from '../../plugins/auth.js';

export async function logsRoutes(app: FastifyInstance): Promise<void> {
  app.addHook('preHandler', authenticate);

  app.get(
    '/',
    { preHandler: [requireRole('super_admin', 'admin', 'audit')] },
    async (request) => {
      const query = request.query as {
        page?: string;
        limit?: string;
        action?: string;
      };

      const page = Math.max(1, Number(query.page) || 1);
      const limit = Math.min(100, Math.max(1, Number(query.limit) || 25));
      const offset = (page - 1) * limit;
      const actionFilter = query.action?.trim();

      const whereClause = actionFilter ? eq(activityLogs.action, actionFilter) : undefined;

      const [logs, totalResult] = await Promise.all([
        db
          .select()
          .from(activityLogs)
          .where(whereClause)
          .orderBy(desc(activityLogs.createdAt))
          .limit(limit)
          .offset(offset),
        db.select({ total: count() }).from(activityLogs).where(whereClause),
      ]);

      const total = Number(totalResult[0]?.total ?? 0);

      return {
        logs: logs.map((log) => ({
          ...log,
          createdAt: log.createdAt.toISOString(),
        })),
        pagination: {
          page,
          limit,
          total,
        },
      };
    },
  );
}
