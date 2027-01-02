import * as path from 'path';
import * as cdk from 'aws-cdk-lib';
import * as ec2 from 'aws-cdk-lib/aws-ec2';
import * as ecs from 'aws-cdk-lib/aws-ecs';
import * as ecsPatterns from 'aws-cdk-lib/aws-ecs-patterns';
import * as lambda from 'aws-cdk-lib/aws-lambda';
import * as rds from 'aws-cdk-lib/aws-rds';
import * as s3 from 'aws-cdk-lib/aws-s3';
import * as sqs from 'aws-cdk-lib/aws-sqs';
import { Construct } from 'constructs';

export interface ComputeEcsStackProps extends cdk.StackProps {
    vpc: ec2.IVpc;
    db: rds.DatabaseInstance;
    databaseName: string;
    auditFunctionUrl: lambda.FunctionUrl;
    predictionFunctionUrl: lambda.FunctionUrl;
    billingBucket: s3.IBucket;
    knowledgeBucket: s3.IBucket;
    billingQueue: sqs.IQueue;
}

export class ComputeEcsStack extends cdk.Stack {
    constructor(scope: Construct, id: string, props: ComputeEcsStackProps) {
        super(scope, id, props);

        const service = new ecsPatterns.ApplicationLoadBalancedFargateService(
            this,
            'BlueprintService',
            {
                vpc: props.vpc,
                taskSubnets: { subnetType: ec2.SubnetType.PUBLIC },
                assignPublicIp: true,
                cpu: 512,
                memoryLimitMiB: 1024,
                publicLoadBalancer: true,
                taskImageOptions: {
                    image: ecs.ContainerImage.fromAsset(path.join(__dirname, '../../../backend')),
                    containerPort: 8080,
                    environment: {
                        SPRING_PROFILES_ACTIVE: 'prod',
                        SPRING_DATASOURCE_URL: `jdbc:postgresql://${props.db.instanceEndpoint.hostname}:${props.db.instanceEndpoint.port}/${props.databaseName}`,
                        AWS_REGION: cdk.Stack.of(this).region,
                        BILLING_BUCKET: props.billingBucket.bucketName,
                        TRACE_KNOWLEDGE_BUCKET: props.knowledgeBucket.bucketName,
                        AUDIT_SERVICE_URL: props.auditFunctionUrl.url,
                        PREDICTION_SERVICE_URL: props.predictionFunctionUrl.url,
                    },
                    secrets: {
                        SPRING_DATASOURCE_USERNAME: ecs.Secret.fromSecretsManager(
                            props.db.secret!,
                            'username',
                        ),
                        SPRING_DATASOURCE_PASSWORD: ecs.Secret.fromSecretsManager(
                            props.db.secret!,
                            'password',
                        ),
                    },
                },
            },
        );

        service.targetGroup.configureHealthCheck({ path: '/actuator/health' });

        props.billingBucket.grantReadWrite(
            service.taskDefinition.taskRole,
        );

        props.knowledgeBucket.grantReadWrite(
            service.taskDefinition.taskRole,
        );

        props.billingQueue.grantConsumeMessages(
            service.taskDefinition.taskRole,
        );

        new cdk.CfnOutput(this, 'BlueprintAlbDns', {
            value: service.loadBalancer.loadBalancerDnsName,
        });
    }
}