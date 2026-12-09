import {describe, expect, test} from "@odoo/hoot";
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
