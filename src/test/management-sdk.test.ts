import assert from "assert";
import { afterAll, beforeEach, describe, it } from "vitest";

import AccountManager from "../script/management-sdk";
import * as adapterTypes from "../utils/adapter/adapter-types";

var request = require("superagent");

var manager: AccountManager;

const testUser: adapterTypes.UserProfile = {
    id: "testId",
    avatar_url: "testAvatarUrl",
    can_change_password: false,
    display_name: "testDisplayName",
    email: "testEmail",
    name: "testUserName",
    permissions: ["manager"],
}

const testDeployment: adapterTypes.Deployment = {
    createdTime: 123,
    name: "testDeployment1",
    key: "testKey1"
};

const testDeployment2: adapterTypes.Deployment = {
    createdTime: 123,
    name: "testDeployment2",
    key: "testKey2"
};
const testApp: adapterTypes.App = {
    name: "testAppName",
    owner: { ...testUser, type: "user" }
}

const codePushRelease: adapterTypes.CodePushRelease = {
    description: "testDescription",
    target_binary_range: "testTargetBinaryRange",
    upload_time: 123456789,
    blob_url: "testBlobUrl",
    size: 123456789
}

describe("Management SDK", () => {

    beforeEach(() => {
        manager = new AccountManager(/*accessKey=*/ "dummyAccessKey", /*customHeaders=*/ null, /*serverUrl=*/ "http://localhost");
    });

    afterAll(() => {
        // Prevent an exception that occurs due to how superagent-mock overwrites methods
        request.Request.prototype._callback = function () { };
    });

    it("methods reject the promise with status code info when an error occurs", async () => {
        mockReturn("Text", 404);

        var methodsWithErrorHandling: any[] = [
            manager.addApp.bind(manager, "appName", "iOS", "React-Native"),
            manager.getApp.bind(manager, "appName"),
            manager.renameApp.bind(manager, "appName", {}),
            manager.removeApp.bind(manager, "appName"),
            manager.transferApp.bind(manager, "appName", "email1"),

            manager.addDeployment.bind(manager, "appName", "deploymentName"),
            manager.getDeployment.bind(manager, "appName", "deploymentName"),
            manager.getDeployments.bind(manager, "appName"),
            manager.renameDeployment.bind(manager, "appName", "deploymentName", { name: "newDeploymentName" }),
            manager.removeDeployment.bind(manager, "appName", "deploymentName"),

            manager.addCollaborator.bind(manager, "appName", "email1"),
            manager.getCollaborators.bind(manager, "appName"),
            manager.removeCollaborator.bind(manager, "appName", "email1"),

            manager.patchRelease.bind(manager, "appName", "deploymentName", "label", { description: "newDescription" }),
            manager.promote.bind(manager, "appName", "deploymentName", "newDeploymentName", { description: "newDescription" }),
            manager.rollback.bind(manager, "appName", "deploymentName", "targetReleaseLabel")
        ];

        // The proper error code and text are passed through on a server error.
        for (const method of methodsWithErrorHandling) {
            await assert.rejects(method(), (error: any) => {
                assert.equal(error.message, "Text");
                assert(error.statusCode);
                return true;
            });
        }
    });

    describe("isAuthenticated", () => {
        it("isAuthenticated handles successful auth", async () => {
            mockReturn(JSON.stringify(testUser), 200);
            const authenticated = await manager.isAuthenticated();
            assert(authenticated, "Should be authenticated");
        });

        it("isAuthenticated handles unsuccessful auth", async () => {
            mockReturn("Unauthorized", 401);
            const authenticated = await manager.isAuthenticated();
            assert(!authenticated, "Should not be authenticated");
        });

        it("isAuthenticated handles unsuccessful auth with promise rejection", async () => {
            mockReturn("Unauthorized", 401);

            // use optional parameter to ask for rejection of the promise if not authenticated
            await assert.rejects(manager.isAuthenticated(true), (err: Error) => {
                assert.equal(err.message, "Unauthorized", "Error message should be 'Unauthorized'");
                return true;
            });
        });

        it("isAuthenticated handles unexpected status codes", async () => {
            mockReturn("Not Found", 404);
            await assert.rejects(manager.isAuthenticated(), (err: Error) => {
                assert.equal(err.message, "Not Found", "Error message should be 'Not Found'");
                return true;
            });
        });
    });

    describe("addApp", () => {
        it("addApp handles successful response", async () => {
            mockReturn(JSON.stringify(testApp), 201, null, { location: "/appName" });
            const obj: any = await manager.addApp("appName", "iOS", "React-Native");
            assert.ok(obj);
        });

        it("addApp handles error response", async () => {
            mockReturn(JSON.stringify({ success: false }), 404);
            await assert.rejects(manager.addApp("appName", "iOS", "React-Native"));
        });
    });

    describe("getApp", () => {
        it("getApp handles JSON response", async () => {
            mockReturn(JSON.stringify(testApp), 200);
            mockUser();
            mockReturn(JSON.stringify([testDeployment, testDeployment2]), 200, `/apps/${testUser.name}/${testApp.name}/deployments/`)

            const obj: any = await manager.getApp("appName");
            assert.ok(obj);
        });
    });

    describe("updateApp", () => {
        it("updateApp handles success response", async () => {
            mockReturn(JSON.stringify(testApp), 200);

            const obj: any = await manager.renameApp("appName", "newAppName");
            assert.ok(!obj);
        });
    });

    describe("removeApp", () => {
        it("removeApp handles success response", async () => {
            mockReturn("", 200);
            mockUser();

            const obj: any = await manager.removeApp("appName");
            assert.ok(!obj);
        });
    });

    describe("transferApp", () => {
        it("transferApp handles successful response", async () => {
            mockReturn("", 201);
            mockUser();
            await manager.transferApp("appName", "email1");
        });
    });

    describe("addDeployment", () => {
        it("addDeployment handles success response", async () => {
            const testDeploymentWithoutPackage: adapterTypes.Deployment = { ...testDeployment, latest_release: null }

            mockReturn(JSON.stringify(testDeploymentWithoutPackage), 201, null, { location: "/deploymentName" });

            const obj: any = await manager.addDeployment("appName", "deploymentName");
            assert.ok(obj);
        });
    });

    describe("getDeployment", () => {
        it("getDeployment handles JSON response", async () => {
            mockReturn(JSON.stringify(testDeployment), 200);
            mockUser();

            const obj: any = await manager.getDeployment("appName", "deploymentName");
            assert.ok(obj);
        });
    });

    describe("getDeployments", () => {
        it("getDeployments handles JSON response", async () => {
            mockReturn(JSON.stringify([testDeployment, testDeployment2]), 200);
            mockUser();

            const obj: any = await manager.getDeployments("appName");
            assert.ok(obj);
        });
    });

    describe("renameDeployment", () => {
        it("renameDeployment handles success response", async () => {
            mockReturn(JSON.stringify(testApp), 200);

            const obj: any = await manager.renameDeployment("appName", "deploymentName", "newDeploymentName");
            assert.ok(!obj);
        });
    });

    describe("removeDeployment", () => {
        it("removeDeployment handles success response", async () => {
            mockReturn("", 200);
            mockUser();

            const obj: any = await manager.removeDeployment("appName", "deploymentName");
            assert.ok(!obj);
        });
    });

    describe("getDeploymentHistory", () => {
        it("getDeploymentHistory handles success response with no packages", async () => {
            mockReturn(JSON.stringify([]), 200);
            mockUser();

            const obj: any = await manager.getDeploymentHistory("appName", "deploymentName");
            assert.ok(obj);
            assert.equal(obj.length, 0);
        });

        it("getDeploymentHistory handles success response with two packages", async () => {
            const release: adapterTypes.CodePushRelease = { ...codePushRelease, label: "v1" };
            const release2: adapterTypes.CodePushRelease = { ...codePushRelease, label: "v2" };

            mockReturn(JSON.stringify([release, release2]), 200);
            mockUser();

            const obj: any = await manager.getDeploymentHistory("appName", "deploymentName");
            assert.ok(obj);
            assert.equal(obj.length, 2);
            assert.equal(obj[0].label, "v1");
            assert.equal(obj[1].label, "v2");
        });

        it("getDeploymentHistory handles error response", async () => {
            mockReturn("", 404);

            await assert.rejects(manager.getDeploymentHistory("appName", "deploymentName"));
        });
    });

    describe("clearDeploymentHistory", () => {
        it("clearDeploymentHistory handles success response", async () => {
            mockReturn("", 204);
            mockUser();

            const obj: any = await manager.clearDeploymentHistory("appName", "deploymentName");
            assert.ok(!obj);
        });

        it("clearDeploymentHistory handles error response", async () => {
            mockReturn("", 404);

            await assert.rejects(manager.clearDeploymentHistory("appName", "deploymentName"));
        });
    });

    describe("addCollaborator", () => {
        it("addCollaborator handles successful response", async () => {
            mockReturn("", 201, null, { location: "/collaborators" });
            mockUser();
            await manager.addCollaborator("appName", "email1");
        });

        it("addCollaborator handles error response", async () => {
            mockReturn("", 404);
            await assert.rejects(manager.addCollaborator("appName", "email1"));
        });
    });

    describe("getCollaborators", () => {
        it("getCollaborators handles success response with no collaborators", async () => {
            mockReturn(JSON.stringify([]), 200);
            mockUser();

            const obj: any = await manager.getCollaborators("appName");
            assert.ok(obj);
            assert.equal(Object.keys(obj).length, 0);
        });

        it("getCollaborators handles success response with multiple collaborators", async () => {
            const testUser2: adapterTypes.UserProfile = {
                ...testUser,
                email: "testEmail2",
                permissions: ["developer"]
            }

            mockReturn(JSON.stringify([testUser, testUser2]), 200);
            mockUser();

            const obj: any = await manager.getCollaborators("appName");
            assert.ok(obj);
            assert.equal(obj[testUser.email].permission, "Owner");
            assert.equal(obj[testUser2.email].permission, "Collaborator");
        });
    });

    describe("removeCollaborator", () => {
        it("removeCollaborator handles success response", async () => {
            mockReturn("", 200);
            mockUser();

            const obj: any = await manager.removeCollaborator("appName", "email1");
            assert.ok(!obj);
        });
    });

    describe("patchRelease", () => {
        it("patchRelease handles success response", async () => {
            const newReleasePackage: adapterTypes.CodePushRelease = { ...codePushRelease, description: "newDescription" };
            mockReturn(JSON.stringify(newReleasePackage), 200);

            const obj: any = await manager.patchRelease("appName", "deploymentName", "label", { description: "newDescription" });
            assert.ok(!obj);
        });

        it("patchRelease handles error response", async () => {
            mockReturn("", 400);

            await assert.rejects(manager.patchRelease("appName", "deploymentName", "label", {}));
        });
    });

    describe("promote", () => {
        it("promote handles success response", async () => {
            const newReleasePackage: adapterTypes.CodePushRelease = { ...codePushRelease, description: "newDescription" };

            mockReturn(JSON.stringify(newReleasePackage), 200);

            const obj: any = await manager.promote("appName", "deploymentName", "newDeploymentName", { description: "newDescription" });
            assert.ok(obj);
            assert.equal(obj.description, "newDescription")
        });

        it("promote handles error response", async () => {
            mockReturn("", 400);

            await assert.rejects(manager.promote("appName", "deploymentName", "newDeploymentName", { rollout: 123 }));
        });
    });

    describe("rollback", () => {
        it("rollback handles success response", async () => {
            mockReturn(JSON.stringify(codePushRelease), 200);

            const obj: any = await manager.rollback("appName", "deploymentName", "v1");
            assert.ok(!obj);
        });

        it("rollback handles error response", async () => {
            mockReturn("", 400);

            await assert.rejects(manager.rollback("appName", "deploymentName", "v1"));
        });
    });
});

function mockUser(): void {
    mockReturn(JSON.stringify(testUser), 200, "/user");
}

// Wrapper for superagent-mock that abstracts away information not needed for SDK tests
function mockReturn(bodyText: string, statusCode: number, pattern?: string, header = {}): void {
    require("superagent-mock")(request, [{
        pattern: "http://localhost" + (pattern ? pattern : "/(\\w+)/?"),
        fixtures: function (match: any, params: any): any {
            var isOk = statusCode >= 200 && statusCode < 300;
            if (!isOk) {
                var err: any = new Error(bodyText);
                err.status = statusCode;
                throw err;
            }
            return { text: bodyText, status: statusCode, ok: isOk, header: header, headers: {} };
        },
        callback: function (match: any, data: any): any { return data; }
    }]);
}
