import * as cdk from 'aws-cdk-lib';
import { NetworkStack } from '../lib/stacks/01-network-stack';
import { DataStack } from '../lib/stacks/02-data-stack';
import { ComputeLambdaStack } from '../lib/stacks/03-compute-lambda-stack';
import { ComputeEcsStack } from '../lib/stacks/04-compute-ecs-stack';

const app = new cdk.App();

const env: cdk.Environment = {
    account: process.env.CDK_DEFAULT_ACCOUNT,
    region: process.env.CDK_DEFAULT_REGION ?? 'us-east-2',
};

const prefix = app.node.tryGetContext('prefix') ?? 'blueprint';
cdk.Tags.of(app).add('Project', 'blueprint');
cdk.Tags.of(app).add('ManagedBy', 'cdk');

const network = new NetworkStack(app, `${prefix}-network`, { env });
const data = new DataStack(app, `${prefix}-data`, { env, vpc: network.vpc });

const lambdas = new ComputeLambdaStack(app, `${prefix}-compute-lambda`, {
    env,
    vpc: network.vpc,
    lambdaSecurityGroup: network.lambdaSecurityGroup,
    dbSecret: data.dbSecret,
});

new ComputeEcsStack(app, `${prefix}-compute-ecs`, {
    env,
    vpc: network.vpc,
    ecsSecurityGroup: network.ecsSecurityGroup,
    dbSecret: data.dbSecret,
    auditServiceUrl: lambdas.auditUrl,
    predictionServiceUrl: lambdas.predictionUrl,
});