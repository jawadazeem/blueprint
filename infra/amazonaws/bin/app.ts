import * as cdk from 'aws-cdk-lib';
import * as ecr from 'aws-cdk-lib/aws-ecr';
import { NetworkStack } from '../stacks/network-stack';
import { DataStack } from '../stacks/data-stack';
import { ComputeLambdaStack } from '../stacks/compute-lambda-stack';
import { ComputeEcsStack } from '../stacks/compute-ecs-stack';
import { PipelineStack } from '../stacks/pipeline-stack';
import { StorageMessagingStack } from '../stacks/storage-messaging-stack';

const app = new cdk.App();

const env: cdk.Environment = {
    account: process.env.CDK_DEFAULT_ACCOUNT,
    region: process.env.CDK_DEFAULT_REGION ?? 'us-east-1',
};

const connectionArn = app.node.tryGetContext('connectionArn') ?? process.env.CODESTAR_CONNECTION_ARN ?? '';
const repoOwner = app.node.tryGetContext('repoOwner') ?? process.env.REPO_OWNER ?? '';
const repoName = app.node.tryGetContext('repoName') ?? process.env.REPO_NAME ?? '';

const storageMessaging = new StorageMessagingStack(
    app,
    'BlueprintStorageMessaging',
    { env },
);

const networkStack = new NetworkStack(app, 'BlueprintNetworkStack', { env });

const dataStack = new DataStack(app, 'BlueprintDataStack', {
    env,
    vpc: networkStack.vpc,
});
dataStack.addDependency(networkStack);

const lambdaStack = new ComputeLambdaStack(app, 'BlueprintComputeLambdaStack', { env });

const backendRepo = new cdk.Stack(app, 'BlueprintEcrStack', { env });
const ecrRepo = new ecr.Repository(backendRepo, 'BlueprintBackendRepo', {
    repositoryName: 'blueprint-backend',
    removalPolicy: cdk.RemovalPolicy.DESTROY,
    emptyOnDelete: true,
});

const ecsStack = new ComputeEcsStack(app, 'BlueprintComputeEcsStack', {
    env,
    vpc: networkStack.vpc,
    db: dataStack.db,
    databaseName: dataStack.databaseName,
    auditFunctionUrl: lambdaStack.auditFunctionUrl,
    predictionFunctionUrl: lambdaStack.predictionFunctionUrl,
    billingBucket: storageMessaging.billingBucket,
    knowledgeBucket: storageMessaging.knowledgeBucket,
    billingQueue: storageMessaging.billingQueue,
});
ecsStack.addDependency(networkStack);
ecsStack.addDependency(dataStack);
ecsStack.addDependency(lambdaStack);
ecsStack.addDependency(backendRepo);
ecsStack.addDependency(storageMessaging);

// Note: Wire codedeployGroup once ComputeEcsStack is switched to CODE_DEPLOY + blue/green target groups.
const codedeployGroup = app.node.tryGetContext('codedeployGroup') as never;

if (connectionArn && repoOwner && repoName && codedeployGroup) {
    const pipelineStack = new PipelineStack(app, 'BlueprintPipelineStack', {
        env,
        connectionArn,
        repoOwner,
        repoName,
        ecrRepo,
        codedeployGroup,
    });
    pipelineStack.addDependency(backendRepo);
    pipelineStack.addDependency(ecsStack);
}