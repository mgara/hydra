import Fastify from 'fastify';
declare module '@fastify/jwt' {
    interface FastifyJWT {
        payload: {
            sub: number;
            username: string;
        };
        user: {
            sub: number;
            username: string;
        };
    }
}
declare module 'fastify' {
    interface FastifyInstance {
        authenticate: (request: FastifyRequest, reply: FastifyReply) => Promise<void>;
    }
}
export declare function createServer(): Promise<ReturnType<typeof Fastify>>;
//# sourceMappingURL=server.d.ts.map