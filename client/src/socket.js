import { io } from 'socket.io-client';

// One shared live connection. The server sends "state" (tables, orders, calls) and "menu".
export const socket = io();
