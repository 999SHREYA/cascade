import { Injectable } from "@nestjs/common";
import {
  ConnectedSocket,
  MessageBody,
  OnGatewayConnection,
  SubscribeMessage,
  WebSocketGateway,
  WebSocketServer,
} from "@nestjs/websockets";
import type { Server, Socket } from "socket.io";
import { REALTIME_EVENTS } from "@cascade/shared";

@Injectable()
@WebSocketGateway({
  namespace: "/events",
  cors: {
    origin: process.env.WEB_ORIGIN ?? "http://localhost:3000",
    credentials: true,
  },
})
export class RealtimeGateway implements OnGatewayConnection {
  @WebSocketServer()
  server!: Server;

  handleConnection(client: Socket) {
    client.emit(REALTIME_EVENTS.connected, { socketId: client.id });
  }

  @SubscribeMessage("join-org")
  async joinOrg(
    @ConnectedSocket() client: Socket,
    @MessageBody() body: { orgId?: string },
  ) {
    if (!body.orgId) return { ok: false };
    await client.join(`org:${body.orgId}`);
    client.emit(REALTIME_EVENTS.orgJoined, { orgId: body.orgId });
    return { ok: true };
  }

  emitToOrg(orgId: string, event: string, payload: unknown) {
    this.server.to(`org:${orgId}`).emit(event, payload);
  }
}
