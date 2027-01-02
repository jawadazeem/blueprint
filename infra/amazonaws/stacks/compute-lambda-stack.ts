import * as path from 'path';
import * as cdk from 'aws-cdk-lib';
import * as lambda from 'aws-cdk-lib/aws-lambda';
import { Construct } from 'constructs';

export class ComputeLambdaStack extends cdk.Stack {
    public readonly auditFunctionUrl: lambda.FunctionUrl;
    public readonly predictionFunctionUrl: lambda.FunctionUrl;

    constructor(scope: Construct, id: string, props?: cdk.StackProps) {
        super(scope, id, props);

        const auditFn = new lambda.DockerImageFunction(this, 'AuditServiceFn', {
            code: lambda.DockerImageCode.fromImageAsset(
                path.join(__dirname, '../../../comp/audit-service'),
            ),
            architecture: lambda.Architecture.ARM_64,
            memorySize: 512,
            timeout: cdk.Duration.seconds(30),
        });

        const predictionFn = new lambda.DockerImageFunction(this, 'PredictionServiceFn', {
            code: lambda.DockerImageCode.fromImageAsset(
                path.join(__dirname, '../../../comp/prediction-service'),
            ),
            architecture: lambda.Architecture.ARM_64,
            memorySize: 512,
            timeout: cdk.Duration.seconds(30),
        });

        this.auditFunctionUrl = auditFn.addFunctionUrl({
            authType: lambda.FunctionUrlAuthType.NONE,
        });

        this.predictionFunctionUrl = predictionFn.addFunctionUrl({
            authType: lambda.FunctionUrlAuthType.NONE,
        });

        new cdk.CfnOutput(this, 'AuditFunctionUrl', { value: this.auditFunctionUrl.url });
        new cdk.CfnOutput(this, 'PredictionFunctionUrl', { value: this.predictionFunctionUrl.url });
    }
}