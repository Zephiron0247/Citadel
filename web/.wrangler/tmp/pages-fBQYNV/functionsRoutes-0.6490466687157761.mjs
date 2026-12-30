import { onRequest as __api_relay_rooms__roomId__messages_ts_onRequest } from "D:\\Projects\\citadel\\web\\functions\\api\\relay\\rooms\\[roomId]\\messages.ts"

export const routes = [
    {
      routePath: "/api/relay/rooms/:roomId/messages",
      mountPath: "/api/relay/rooms/:roomId",
      method: "",
      middlewares: [],
      modules: [__api_relay_rooms__roomId__messages_ts_onRequest],
    },
  ]