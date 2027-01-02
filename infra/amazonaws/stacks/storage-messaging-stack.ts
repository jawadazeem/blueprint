
import * as cdk from 'aws-cdk-lib';
import { Construct } from 'constructs';
import * as s3 from 'aws-cdk-lib/aws-s3';
import * as sqs from 'aws-cdk-lib/aws-sqs';
import * as s3n from 'aws-cdk-lib/aws-s3-notifications';

export interface StorageMessagingStackProps extends cdk.StackProps {}

export class StorageMessagingStack extends cdk.Stack {
    public readonly billingBucket: s3.Bucket;
    public readonly knowledgeBucket: s3.Bucket;
    public readonly billingQueue: sqs.Queue;
    public readonly billingDeadLetterQueue: sqs.Queue;

    constructor(
        scope: Construct,
        id: string,
        props?: StorageMessagingStackProps,
    ) {
        super(scope, id, props);

        const environment = this.node.tryGetContext('environment') ?? 'dev';

        const suffix = `${cdk.Stack.of(this).account}-${cdk.Stack.of(this).region}`;

        // Billing files, organization context, and ingestion error logs.
        this.billingBucket = new s3.Bucket(this, 'BillingBucket', {
            bucketName: `blueprint-cloud-billing-${environment}-${suffix}`,
            encryption: s3.BucketEncryption.S3_MANAGED,
            blockPublicAccess: s3.BlockPublicAccess.BLOCK_ALL,
            enforceSSL: true,
            versioned: true,
            removalPolicy: cdk.RemovalPolicy.RETAIN,
            lifecycleRules: [
                {
                    noncurrentVersionExpiration: cdk.Duration.days(90),
                },
            ],
        });

        // Trace knowledge documents.
        this.knowledgeBucket = new s3.Bucket(this, 'KnowledgeBucket', {
            bucketName: `blueprint-trace-knowledge-${environment}-${suffix}`,
            encryption: s3.BucketEncryption.S3_MANAGED,
            blockPublicAccess: s3.BlockPublicAccess.BLOCK_ALL,
            enforceSSL: true,
            versioned: true,
            removalPolicy: cdk.RemovalPolicy.RETAIN,
            lifecycleRules: [
                {
                    noncurrentVersionExpiration: cdk.Duration.days(90),
                },
            ],
        });

        // Dead-letter queue for repeatedly failing ingestion messages.
        this.billingDeadLetterQueue = new sqs.Queue(
            this,
            'BillingDeadLetterQueue',
            {
                queueName: 'billing-event-dlq',
                retentionPeriod: cdk.Duration.days(14),
                encryption: sqs.QueueEncryption.SQS_MANAGED,
            },
        );

        // Queue consumed by BillingEventListener.
        this.billingQueue = new sqs.Queue(this, 'BillingEventQueue', {
            queueName: 'billing-event-queue',
            visibilityTimeout: cdk.Duration.minutes(3),
            retentionPeriod: cdk.Duration.days(4),
            encryption: sqs.QueueEncryption.SQS_MANAGED,
            deadLetterQueue: {
                queue: this.billingDeadLetterQueue,
                maxReceiveCount: 5,
            },
        });

        // Send only CSV object-created notifications to SQS.
        this.billingBucket.addEventNotification(
            s3.EventType.OBJECT_CREATED,
            new s3n.SqsDestination(this.billingQueue),
            {
                suffix: '.csv',
            },
        );

        new cdk.CfnOutput(this, 'BillingBucketName', {
            value: this.billingBucket.bucketName,
        });

        new cdk.CfnOutput(this, 'KnowledgeBucketName', {
            value: this.knowledgeBucket.bucketName,
        });

        new cdk.CfnOutput(this, 'BillingQueueUrl', {
            value: this.billingQueue.queueUrl,
        });

        new cdk.CfnOutput(this, 'BillingQueueArn', {
            value: this.billingQueue.queueArn,
        });

        new cdk.CfnOutput(this, 'BillingDeadLetterQueueUrl', {
            value: this.billingDeadLetterQueue.queueUrl,
        });
    }
}
