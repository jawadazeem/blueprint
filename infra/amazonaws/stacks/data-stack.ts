import * as cdk from 'aws-cdk-lib';
import * as ec2 from 'aws-cdk-lib/aws-ec2';
import * as rds from 'aws-cdk-lib/aws-rds';
import { Construct } from 'constructs';

export interface DataStackProps extends cdk.StackProps {
    vpc: ec2.Vpc;
}

export class DataStack extends cdk.Stack {
    public readonly db: rds.DatabaseInstance;
    public readonly databaseName = 'billingdb';

    constructor(scope: Construct, id: string, props: DataStackProps) {
        super(scope, id, props);

        this.db = new rds.DatabaseInstance(this, 'Postgres', {
            vpc: props.vpc,
            vpcSubnets: { subnetType: ec2.SubnetType.PRIVATE_ISOLATED },
            engine: rds.DatabaseInstanceEngine.postgres({
                version: rds.PostgresEngineVersion.VER_16,
            }),
            instanceType: ec2.InstanceType.of(ec2.InstanceClass.T4G, ec2.InstanceSize.MICRO),
            allocatedStorage: 20,
            databaseName: this.databaseName,
            credentials: rds.Credentials.fromGeneratedSecret('app_admin'),
            multiAz: false,
            backupRetention: cdk.Duration.days(0),
            removalPolicy: cdk.RemovalPolicy.DESTROY,
            deletionProtection: false,
        });

        this.db.connections.allowFrom(
            ec2.Peer.ipv4(props.vpc.vpcCidrBlock),
            ec2.Port.tcp(5432),
        );

        new cdk.CfnOutput(this, 'DbSecretArn', {
            value: this.db.secret!.secretArn,
        });
    }
}