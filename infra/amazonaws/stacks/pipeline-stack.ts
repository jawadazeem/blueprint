import * as cdk from 'aws-cdk-lib';
import * as codebuild from 'aws-cdk-lib/aws-codebuild';
import * as codedeploy from 'aws-cdk-lib/aws-codedeploy';
import * as codepipeline from 'aws-cdk-lib/aws-codepipeline';
import * as cpActions from 'aws-cdk-lib/aws-codepipeline-actions';
import * as ecr from 'aws-cdk-lib/aws-ecr';
import { Construct } from 'constructs';

export interface PipelineStackProps extends cdk.StackProps {
    connectionArn: string;
    repoOwner: string;
    repoName: string;
    ecrRepo: ecr.IRepository;
    codedeployGroup: codedeploy.IEcsDeploymentGroup;
}

export class PipelineStack extends cdk.Stack {
    constructor(scope: Construct, id: string, props: PipelineStackProps) {
        super(scope, id, props);

        const sourceOutput = new codepipeline.Artifact('SourceArtifact');
        const buildOutput = new codepipeline.Artifact('BuildArtifact');

        const buildProject = new codebuild.PipelineProject(this, 'BlueprintBuild', {
            environment: {
                buildImage: codebuild.LinuxBuildImage.STANDARD_7_0, // CDK default Linux image
                privileged: true,
                environmentVariables: {
                    ECR_REPO_URI: { value: props.ecrRepo.repositoryUri },
                },
            },
            buildSpec: codebuild.BuildSpec.fromSourceFilename('infra/buildspec-ecs.yml'),
        });

        props.ecrRepo.grantPullPush(buildProject.grantPrincipal);

        new codepipeline.Pipeline(this, 'BlueprintPipeline', {
            pipelineType: codepipeline.PipelineType.V2,
            stages: [
                {
                    stageName: 'Source',
                    actions: [
                        new cpActions.CodeStarConnectionsSourceAction({
                            actionName: 'GitHub_Source',
                            owner: props.repoOwner,
                            repo: props.repoName,
                            branch: 'main',
                            connectionArn: props.connectionArn,
                            output: sourceOutput,
                        }),
                    ],
                },
                {
                    stageName: 'Build',
                    actions: [
                        new cpActions.CodeBuildAction({
                            actionName: 'Build_And_Gate',
                            project: buildProject,
                            input: sourceOutput,
                            outputs: [buildOutput],
                        }),
                    ],
                },
                {
                    stageName: 'Deploy_ECS',
                    actions: [
                        new cpActions.CodeDeployEcsDeployAction({
                            actionName: 'BlueGreen_ECS',
                            deploymentGroup: props.codedeployGroup,
                            appSpecTemplateInput: buildOutput,
                            appSpecTemplateFile: buildOutput.atPath('appspec.yaml'),
                            taskDefinitionTemplateInput: buildOutput,
                            taskDefinitionTemplateFile: buildOutput.atPath('taskdef.json'),
                            containerImageInputs: [
                                {
                                    input: buildOutput,
                                    taskDefinitionPlaceholder: 'IMAGE_URI',
                                },
                            ],
                        }),
                    ],
                },
            ],
        });
    }
}