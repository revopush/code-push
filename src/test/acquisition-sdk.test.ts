import * as assert from "assert";
import { afterEach, beforeEach, describe, it } from "vitest";

import * as acquisitionSdk from "../script/acquisition-sdk";
import * as acquisitionRestMock from "./acquisition-rest-mock";
import * as types from "../script/types";
import { CodePushPackageError } from "../script/code-push-error"

const mockApi = acquisitionRestMock;
var latestPackage: types.UpdateCheckResponse = clone(mockApi.latestPackage);

var configuration: acquisitionSdk.Configuration = {
    appVersion: "1.5.0",
    clientUniqueId: "My iPhone",
    deploymentKey: mockApi.validDeploymentKey,
    serverUrl: mockApi.serverUrl,
}

var templateCurrentPackage: acquisitionSdk.Package = {
    deploymentKey: mockApi.validDeploymentKey,
    description: "Standard description",
    label: "v1",
    appVersion: latestPackage.target_binary_range,
    packageHash: "hash001",
    isMandatory: false,
    packageSize: 100
};

var scriptUpdateResult: acquisitionSdk.RemotePackage = {
    deploymentKey: mockApi.validDeploymentKey,
    description: latestPackage.description,
    downloadUrl: latestPackage.download_url,
    label: latestPackage.label,
    appVersion: latestPackage.target_binary_range,
    isMandatory: latestPackage.is_mandatory,
    packageHash: latestPackage.package_hash,
    packageSize: latestPackage.package_size,
    bundleDiffBlobUrl: undefined,
    assetDownloadUrl: undefined,
    assetHash: undefined,
    bundleHash: undefined,
    bundleBlobUrl: undefined,
    basePackage: undefined,
};

var nativeUpdateResult: acquisitionSdk.NativeUpdateNotification = {
    updateAppVersion: true,
    appVersion: latestPackage.target_binary_range
};

type QueryResult = { error: Error; returnPackage: any };

function queryUpdate(acquisition: acquisitionSdk.AcquisitionManager, currentPackage: acquisitionSdk.Package): Promise<QueryResult> {
    return new Promise((resolve) => acquisition.queryUpdateWithCurrentPackage(currentPackage, (error: Error, returnPackage: any) => resolve({ error, returnPackage })));
}

function reportDeploy(acquisition: acquisitionSdk.AcquisitionManager, status: string): Promise<{ error: Error; parameter: void }> {
    return new Promise((resolve) => acquisition.reportStatusDeploy(templateCurrentPackage, status, "1.5.0", mockApi.validDeploymentKey, (error: Error, parameter: void) => resolve({ error, parameter })));
}

function reportDownload(acquisition: acquisitionSdk.AcquisitionManager): Promise<{ error: Error; parameter: void }> {
    return new Promise((resolve) => acquisition.reportStatusDownload(templateCurrentPackage, (error: Error, parameter: void) => resolve({ error, parameter })));
}

function apiCallsDisabled(): boolean {
    return (acquisitionSdk.AcquisitionManager as any)._apiCallsDisabled;
}

describe("Acquisition SDK", () => {
    beforeEach(() => {
        mockApi.setLatestPackage(clone(latestPackage));
        mockApi.setServerUrl("http://myurl.com");
    });

    afterEach(() => {
        (acquisitionSdk.AcquisitionManager as any)._apiCallsDisabled = false;
    });

    it("Package with lower label and different package hash gives update", async () => {
        var acquisition = new acquisitionSdk.AcquisitionManager(new mockApi.HttpRequester(), configuration);
        const { error, returnPackage } = await queryUpdate(acquisition, templateCurrentPackage);
        assert.equal(null, error);
        assert.deepEqual(scriptUpdateResult, returnPackage);
    });

    it("Package with equal package hash gives no update", async () => {
        var equalVersionPackage: acquisitionSdk.Package = clone(templateCurrentPackage);
        equalVersionPackage.packageHash = latestPackage.package_hash;

        var acquisition = new acquisitionSdk.AcquisitionManager(new mockApi.HttpRequester(), configuration);
        const { error, returnPackage } = await queryUpdate(acquisition, equalVersionPackage);
        assert.equal(null, error);
        assert.equal(null, returnPackage);
    });

    it("Package with higher different hash and higher label version gives update", async () => {
        var higherVersionPackage: acquisitionSdk.Package = clone(templateCurrentPackage);
        higherVersionPackage.packageHash = "hash990";

        var acquisition = new acquisitionSdk.AcquisitionManager(new mockApi.HttpRequester(), configuration);
        const { error, returnPackage } = await queryUpdate(acquisition, higherVersionPackage);
        assert.equal(null, error);
        assert.deepEqual(scriptUpdateResult, returnPackage);
    });

    it("Package with lower native version gives update notification", async () => {
        var lowerAppVersionPackage: acquisitionSdk.Package = clone(templateCurrentPackage);
        lowerAppVersionPackage.appVersion = "0.0.1";

        var acquisition = new acquisitionSdk.AcquisitionManager(new mockApi.HttpRequester(), configuration);
        const { error, returnPackage } = await queryUpdate(acquisition, lowerAppVersionPackage);
        assert.equal(null, error);
        assert.deepEqual(nativeUpdateResult, returnPackage);
    });

    it("Package with higher native version gives no update", async () => {
        var higherAppVersionPackage: acquisitionSdk.Package = clone(templateCurrentPackage);
        higherAppVersionPackage.appVersion = "9.9.0";

        var acquisition = new acquisitionSdk.AcquisitionManager(new mockApi.HttpRequester(), configuration);
        const { error, returnPackage } = await queryUpdate(acquisition, higherAppVersionPackage);
        assert.equal(null, error);
        assert.deepEqual(null, returnPackage);
    });

    it("An empty response gives no update", async () => {
        var lowerAppVersionPackage: acquisitionSdk.Package = clone(templateCurrentPackage);
        lowerAppVersionPackage.appVersion = "0.0.1";

        var emptyResponse: acquisitionSdk.Http.Response = {
            statusCode: 200,
            body: JSON.stringify({})
        };

        var acquisition = new acquisitionSdk.AcquisitionManager(new mockApi.CustomResponseHttpRequester(emptyResponse), configuration);
        const { error } = await queryUpdate(acquisition, lowerAppVersionPackage);
        assert.equal(null, error);
    });

    it("An unexpected (but valid) JSON response gives no update", async () => {
        var lowerAppVersionPackage: acquisitionSdk.Package = clone(templateCurrentPackage);
        lowerAppVersionPackage.appVersion = "0.0.1";

        var unexpectedResponse: acquisitionSdk.Http.Response = {
            statusCode: 200,
            body: JSON.stringify({ unexpected: "response" })
        };

        var acquisition = new acquisitionSdk.AcquisitionManager(new mockApi.CustomResponseHttpRequester(unexpectedResponse), configuration);
        const { error } = await queryUpdate(acquisition, lowerAppVersionPackage);
        assert.equal(null, error);
    });

    it("Package for companion app ignores high native version and gives update", async () => {
        var higherAppVersionCompanionPackage: acquisitionSdk.Package = clone(templateCurrentPackage);
        higherAppVersionCompanionPackage.appVersion = "9.9.0";

        var companionAppConfiguration = { ...configuration, ignoreAppVersion: true };

        var acquisition = new acquisitionSdk.AcquisitionManager(new mockApi.HttpRequester(), companionAppConfiguration);
        const { error, returnPackage } = await queryUpdate(acquisition, higherAppVersionCompanionPackage);
        assert.equal(null, error);
        assert.deepEqual(scriptUpdateResult, returnPackage);
    });

    it("If latest package is mandatory, returned package is mandatory", async () => {
        mockApi.latestPackage.is_mandatory = true;
        var acquisition = new acquisitionSdk.AcquisitionManager(new mockApi.HttpRequester(), configuration);
        const { error, returnPackage } = await queryUpdate(acquisition, templateCurrentPackage);
        assert.equal(null, error);
        assert.equal(true, returnPackage.isMandatory);
    });

    it("If invalid arguments are provided, an error is raised", () => {
        var invalidPackage: acquisitionSdk.Package = clone(templateCurrentPackage);
        invalidPackage.appVersion = null;
        var expectedError = new CodePushPackageError("Calling common acquisition SDK with incorrect package")

        var acquisition = new acquisitionSdk.AcquisitionManager(new mockApi.HttpRequester(), configuration);
        assert.throws(
            () => acquisition.queryUpdateWithCurrentPackage(invalidPackage, () => assert.fail("Should throw an error if the native implementation gave an incorrect package")),
            (error: Error) => {
                assert.deepEqual(error, expectedError);
                assert.equal(error instanceof CodePushPackageError, true);
                return true;
            }
        );
    });

    it("If an invalid JSON response is returned by the server, an error is raised", async () => {
        var lowerAppVersionPackage: acquisitionSdk.Package = clone(templateCurrentPackage);
        lowerAppVersionPackage.appVersion = "0.0.1";

        var invalidJsonResponse: acquisitionSdk.Http.Response = {
            statusCode: 200,
            body: "invalid {{ json"
        };

        var acquisition = new acquisitionSdk.AcquisitionManager(new mockApi.CustomResponseHttpRequester(invalidJsonResponse), configuration);
        const { error } = await queryUpdate(acquisition, lowerAppVersionPackage);
        assert.notEqual(null, error);
    });

    it("reportStatusDeploy(...) signals completion", async () => {
        var acquisition = new acquisitionSdk.AcquisitionManager(new mockApi.HttpRequester(), configuration);
        const { error, parameter } = await reportDeploy(acquisition, acquisitionSdk.AcquisitionStatus.DeploymentFailed);
        assert.equal(error, null);
        assert.equal(parameter, /*expected*/ null);
    });

    it("reportStatusDownload(...) signals completion", async () => {
        var acquisition = new acquisitionSdk.AcquisitionManager(new mockApi.HttpRequester(), configuration);
        const { error, parameter } = await reportDownload(acquisition);
        assert.equal(error, null);
        assert.equal(parameter, /*expected*/ null);
    });

    it("disables api calls on unsuccessful response from the Revopush server", async () => {
        // Only a server whose URL contains revopush.org disables calls (AcquisitionManager.BASE_URL_PART).
        var revopushConfiguration = { ...configuration, serverUrl: "https://api.revopush.org" };
        var notFound: acquisitionSdk.Http.Response = { statusCode: 404, body: "Not found" };

        var acquisition = new acquisitionSdk.AcquisitionManager(new mockApi.CustomResponseHttpRequester(notFound), revopushConfiguration);
        const first = await queryUpdate(acquisition, templateCurrentPackage);
        assert.notEqual(first.error, null);
        assert.strictEqual(apiCallsDisabled(), true);

        // While disabled, every call answers at once without reaching the server.
        const second = await queryUpdate(acquisition, templateCurrentPackage);
        assert.strictEqual(second.error, null);
        assert.strictEqual(second.returnPackage, null);
        assert.equal((await reportDeploy(acquisition, acquisitionSdk.AcquisitionStatus.DeploymentSucceeded)).error, null);
        assert.equal((await reportDownload(acquisition)).error, null);
        assert.strictEqual(apiCallsDisabled(), true);
    });

    it("doesn't disable api calls on successful response from the Revopush server", async () => {
        mockApi.setServerUrl("https://api.revopush.org");
        var revopushConfiguration = { ...configuration, serverUrl: "https://api.revopush.org" };
        var acquisition = new acquisitionSdk.AcquisitionManager(new mockApi.HttpRequester(), revopushConfiguration);

        await queryUpdate(acquisition, templateCurrentPackage);
        assert.strictEqual(apiCallsDisabled(), false);

        const { returnPackage } = await queryUpdate(acquisition, templateCurrentPackage);
        assert.notStrictEqual(returnPackage, null);

        await reportDeploy(acquisition, acquisitionSdk.AcquisitionStatus.DeploymentSucceeded);
        assert.strictEqual(apiCallsDisabled(), false);

        await reportDownload(acquisition);
        assert.strictEqual(apiCallsDisabled(), false);
    });
});

describe("Acquisition SDK: shadow base fields", () => {
    function respondWith(updateInfo: any): Promise<QueryResult> {
        const requester = {
            request: (verb: number, url: string, cb: any) => {
                cb(null, { statusCode: 200, body: JSON.stringify({ update_info: updateInfo }) });
            }
        };
        const sdk = new acquisitionSdk.AcquisitionManager(<any>requester, configuration);
        return queryUpdate(sdk, templateCurrentPackage);
    }

    const baseInfo = {
        is_available: true,
        target_binary_range: "1.5.0",
        package_hash: "newhash",
        download_url: "http://example.com/full.zip",
        bundle_diff_blob_url: "http://example.com/bdiff.zip"
    };

    it("maps bundle_hash and bundle_blob_url", async () => {
        const { error, returnPackage: remote } = await respondWith({ ...baseInfo, bundle_hash: "bh1", bundle_blob_url: "http://example.com/b.zip" });
        assert.strictEqual(error, null);
        assert.strictEqual(remote.bundleHash, "bh1");
        assert.strictEqual(remote.bundleBlobUrl, "http://example.com/b.zip");
    });

    it("maps base_package", async () => {
        const { returnPackage: remote } = await respondWith({ ...baseInfo, base_package: { package_hash: "basehash" } });
        assert.strictEqual(remote.basePackage.packageHash, "basehash");
    });

    it("leaves basePackage undefined when base_package is absent", async () => {
        const { returnPackage: remote } = await respondWith(baseInfo);
        assert.strictEqual(remote.basePackage, undefined);
    });
});

function clone<T>(initialObject: T): T {
    return JSON.parse(JSON.stringify(initialObject));
}
