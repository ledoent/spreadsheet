import {advanceTime, describe, expect, freezeTime, test} from "@odoo/hoot";
import {SpreadsheetTransportService} from "@spreadsheet_oca/spreadsheet/bundle/spreadsheet_renderer.esm";

describe.current.tags("headless");

function makeTransport() {
    const calls = [];
    const orm = {
        silent: {
            call: (model, method, args) => {
                calls.push(args[1]);
                return Promise.resolve(true);
            },
        },
    };
    const bus = {
        callbacks: [],
        channels: [],
        deleted: [],
        addChannel(channel) {
            this.channels.push(channel);
        },
        deleteChannel(channel) {
            this.deleted.push(channel);
        },
        subscribe(type, callback) {
            bus.callbacks.push(callback);
            return () => {
                bus.callbacks = bus.callbacks.filter((cb) => cb !== callback);
            };
        },
    };
    const transport = new SpreadsheetTransportService(
        orm,
        bus,
        "spreadsheet.spreadsheet",
        1
    );
    return {transport, bus, calls};
}

test("queues messages until a listener registers", () => {
    const {transport, bus} = makeTransport();
    const received = [];
    bus.callbacks[0]({id: 1, type: "REMOTE_REVISION"});
    bus.callbacks[0]({id: 2, type: "REMOTE_REVISION"});
    transport.onNewMessage("client", (message) => received.push(message.id));
    bus.callbacks[0]({id: 1, type: "CLIENT_MOVED"});
    expect(received).toEqual([1, 1]);
});

test("leave stops listening to the bus", () => {
    const {transport, bus} = makeTransport();
    const received = [];
    transport.onNewMessage("client", (message) => received.push(message));
    transport.leave("client");
    expect(bus.callbacks).toHaveLength(0);
    expect(bus.deleted).toEqual(["spreadsheet_oca;spreadsheet.spreadsheet;1"]);
    expect(received).toHaveLength(0);
});

function cursorAt(col) {
    return {type: "CLIENT_MOVED", client: {id: "client", position: {col, row: 0}}};
}

test("cursor moves are sent once, with the last position", async () => {
    freezeTime();
    const {transport, calls} = makeTransport();
    await transport.sendMessage(cursorAt(1));
    await transport.sendMessage(cursorAt(2));
    await transport.sendMessage(cursorAt(3));
    expect(calls).toHaveLength(0);
    await advanceTime(200);
    expect(calls).toEqual([cursorAt(3)]);
});

test("revisions are sent right away", async () => {
    freezeTime();
    const {transport, calls} = makeTransport();
    const revision = {type: "REMOTE_REVISION", nextRevisionId: "rev-1"};
    await transport.sendMessage(revision);
    expect(calls).toEqual([revision]);
});

test("leave drops a pending cursor move", async () => {
    freezeTime();
    const {transport, calls} = makeTransport();
    await transport.sendMessage(cursorAt(1));
    transport.leave("client");
    await advanceTime(200);
    expect(calls).toHaveLength(0);
});
